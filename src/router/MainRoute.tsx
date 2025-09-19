import { Navigate, Route, Routes } from "react-router";
import { BrowserRouter } from "react-router";
import Login from "../component/Login/Login";
import Signup from "../component/Signup/Signup";
import ChatBase from "../component/Chatbase/ChatBase";
import VideoCall from "../component/VideoCall/VideoCall";

const MainRoute = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/chat" element={<ChatBase />} />
        <Route path="/video" element={<VideoCall />} />
      </Routes>
    </BrowserRouter>
  );
};

export default MainRoute;
