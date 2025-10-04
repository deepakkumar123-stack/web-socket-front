import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { useEffect, useState } from "react";

import LoginForm from "./Login";
import ChatPage from "./ChatPage";
import { getSocket, disconnectSocket } from "./socket"; // New socket manager

export const API_URL = "https://7c22vkgr-3000.inc1.devtunnels.ms";

function App() {
  const [user, setUser] = useState<{ _id?: string } | null>(null);
  const [socket, setSocket] = useState<any>(null);

  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    if (storedUser) {
      try {
        const userData = JSON.parse(storedUser);
        setUser(userData);

        // Initialize socket only when user is available
        const socketInstance = getSocket();
        setSocket(socketInstance);

        socketInstance.on("connect", () => {
          console.log("✅ Connected to server with ID:", socketInstance.id);
        });
      } catch (err) {
        console.error("Invalid user data in localStorage", err);
      }
    }

    return () => {
      // Cleanup on unmount
      disconnectSocket();
    };
  }, []);

  console.log("Current user:", user);

  return (
    <Router>
      <Routes>
        <Route
          path="/chat"
          element={
            user?._id ? (
              <Navigate to={`/chat/${user._id}`} />
            ) : (
              <Navigate to="/" />
            )
          }
        />
        <Route
          path="/chat/:currentUserId"
          element={
            socket ? <ChatPage socket={socket} /> : <div>Connecting...</div>
          }
        />
        <Route path="/" element={<LoginForm />} />
      </Routes>
    </Router>
  );
}

export default App;
