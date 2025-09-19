import React, { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

const socket = io("http://192.168.6.101:4000"); // NestJS backend URL

export default function VideoCall() {
  const [roomId] = useState("room1");
  const [joined, setJoined] = useState(false);

  const localAudioRef = useRef<HTMLAudioElement>(null);
  const remoteAudioRefs = useRef<{ [id: string]: HTMLAudioElement }>({});
  const peerConnections = useRef<{ [id: string]: RTCPeerConnection }>({});
  const localStreamRef = useRef<MediaStream | null>(null);

  // Start call on user interaction (required for autoplay)
  const startCall = async () => {
    if (joined) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });
      localStreamRef.current = stream;

      if (localAudioRef.current) {
        localAudioRef.current.srcObject = stream;
        localAudioRef.current.muted = true; // avoid echo
      }

      socket.emit("join", roomId);
      console.log("[ROOM] Joined", roomId);
      setJoined(true);
    } catch (err) {
      console.error("Error accessing microphone:", err);
    }
  };

  useEffect(() => {
    // Handle new user joining
    socket.on("user-joined", async (clientId: string) => {
      console.log("[JOINED] User", clientId, "joined");

      if (!localStreamRef.current) return;

      const pc = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
      });
      peerConnections.current[clientId] = pc;

      // Add local tracks
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current!);
      });

      // Remote track
      pc.ontrack = (event) => {
        console.log(
          "[TRACK] Received remote track from",
          clientId,
          event.streams[0]
        );
        if (!remoteAudioRefs.current[clientId]) {
          const audioEl = document.createElement("audio");
          audioEl.autoplay = true;
          audioEl.controls = true;
          audioEl.srcObject = event.streams[0];
          document.getElementById("remote-audios")?.appendChild(audioEl);
          remoteAudioRefs.current[clientId] = audioEl;
        } else {
          remoteAudioRefs.current[clientId].srcObject = event.streams[0];
        }
      };

      // ICE candidates
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          console.log("[ICE] Sending to", clientId, event.candidate);
          socket.emit("ice-candidate", {
            target: clientId,
            candidate: event.candidate,
          });
        }
      };

      // Create offer
      try {
        const offer = await pc.createOffer();
        console.log("[OFFER] Created for", clientId, offer);
        await pc.setLocalDescription(offer);
        socket.emit("offer", { target: clientId, offer });
      } catch (err) {
        console.error("[OFFER] Error creating offer for", clientId, err);
      }
    });

    // Handle incoming offer
    socket.on("offer", async (data: any) => {
      const { senderId, offer } = data;
      console.log("[OFFER] Received from", senderId, offer);

      if (!localStreamRef.current) return;

      let pc = peerConnections.current[senderId];
      if (!pc) {
        pc = new RTCPeerConnection({
          iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
        });
        peerConnections.current[senderId] = pc;

        // Add local tracks
        localStreamRef.current
          .getTracks()
          .forEach((track) => pc!.addTrack(track, localStreamRef.current!));

        // Remote track
        pc.ontrack = (event) => {
          console.log(
            "[TRACK] Received remote track from",
            senderId,
            event.streams[0]
          );
          if (!remoteAudioRefs.current[senderId]) {
            const audioEl = document.createElement("audio");
            audioEl.autoplay = true;
            audioEl.controls = true;
            audioEl.srcObject = event.streams[0];
            document.getElementById("remote-audios")?.appendChild(audioEl);
            remoteAudioRefs.current[senderId] = audioEl;
          } else {
            remoteAudioRefs.current[senderId].srcObject = event.streams[0];
          }
        };

        // ICE candidates
        pc.onicecandidate = (event) => {
          if (event.candidate) {
            console.log("[ICE] Sending to", senderId, event.candidate);
            socket.emit("ice-candidate", {
              target: senderId,
              candidate: event.candidate,
            });
          }
        };
      }

      try {
        if (pc.signalingState !== "stable") {
          console.warn(
            "[OFFER] Cannot handle offer, signalingState:",
            pc.signalingState
          );
          return;
        }
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await pc.createAnswer();
        console.log("[ANSWER] Created for", senderId, answer);
        await pc.setLocalDescription(answer);
        socket.emit("answer", { target: senderId, answer });
      } catch (err) {
        console.error("[OFFER] Error handling offer from", senderId, err);
      }
    });

    // Handle answer
    socket.on("answer", async (data: any) => {
      const { senderId, answer } = data;
      console.log("[ANSWER] Received from", senderId, answer);

      const pc = peerConnections.current[senderId];
      if (!pc) return;

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
      } catch (err) {
        console.error(
          "[ANSWER] Error setting remote answer from",
          senderId,
          err
        );
      }
    });

    // Handle ICE candidate
    socket.on("ice-candidate", async (data: any) => {
      const { senderId, candidate } = data;
      console.log("[ICE] Received from", senderId, candidate);

      const pc = peerConnections.current[senderId];
      if (!pc) return;

      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.error("[ICE] Error adding candidate from", senderId, err);
      }
    });

    return () => {
      socket.disconnect();
      Object.values(peerConnections.current).forEach((pc) => pc.close());
    };
  }, [roomId, joined]);

  return (
    <div className="flex flex-col items-center gap-4">
      <h2>Audio Call - Room: {roomId}</h2>
      {!joined && <button onClick={startCall}>Start Audio Call</button>}
      <audio ref={localAudioRef} autoPlay muted />
      <div id="remote-audios" className="flex flex-col gap-2 mt-4">
        <p>Remote audio streams will appear below:</p>
      </div>
    </div>
  );
}
