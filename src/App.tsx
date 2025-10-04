import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { io, Socket } from "socket.io-client";
import { useEffect, useState } from "react";
import LoginForm from "./Login";
import ChatPage from "./ChatPage";

export const API_URL = "https://7c22vkgr-3000.inc1.devtunnels.ms";

function App() {
  const [user, setUser] = useState<{
    _id?: string;
    name?: string;
    email?: string;
  } | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("token");
    const storedUser = localStorage.getItem("user");

    if (token && storedUser) {
      try {
        const userData = JSON.parse(storedUser);
        setUser(userData);

        // Initialize socket connection with authentication
        const socketInstance = io(API_URL, {
          transports: ["websocket", "polling"],
          auth: {
            token: token,
          },
        });

        socketInstance.on("connect", () => {
          console.log("✅ Connected to server with ID:", socketInstance.id);
          setLoading(false);
        });

        socketInstance.on("disconnect", () => {
          console.log("❌ Disconnected from server");
        });

        socketInstance.on("connect_error", (error) => {
          console.error("❌ Socket connection error:", error);
          setLoading(false);
          // If authentication fails, logout user
          if (error.message.includes("auth")) {
            handleLogout();
          }
        });

        setSocket(socketInstance);
      } catch (err) {
        console.error("Invalid user data in localStorage", err);
        localStorage.removeItem("user");
        localStorage.removeItem("token");
        setLoading(false);
      }
    } else {
      setLoading(false);
    }
  }, []);

  const handleLogin = (userData: any, token: string) => {
    setUser(userData);
    localStorage.setItem("user", JSON.stringify(userData));
    localStorage.setItem("token", token);

    // Reinitialize socket after login
    const socketInstance = io(API_URL, {
      transports: ["websocket", "polling"],
      auth: { token },
    });

    socketInstance.on("connect", () => {
      console.log("✅ Connected after login:", socketInstance.id);
    });

    setSocket(socketInstance);
  };

  const handleLogout = () => {
    setUser(null);
    setSocket(null);
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    if (socket) {
      socket.disconnect();
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <Router>
      <div className="min-h-screen bg-gray-100">
        {user && (
          <nav className="bg-blue-600 text-white p-4 shadow-lg">
            <div className="container mx-auto flex justify-between items-center">
              <h1 className="text-xl font-bold">Chat App</h1>
              <div className="flex items-center space-x-4">
                <span>Welcome, {user.name}</span>
                <button
                  onClick={handleLogout}
                  className="bg-red-500 hover:bg-red-600 px-4 py-2 rounded-lg transition-colors"
                >
                  Logout
                </button>
              </div>
            </div>
          </nav>
        )}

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
              socket && user ? (
                <ChatPage socket={socket} user={user} />
              ) : (
                <Navigate to="/" />
              )
            }
          />
          <Route
            path="/"
            element={
              user ? (
                <Navigate to="/chat" />
              ) : (
                <LoginForm onLogin={handleLogin} />
              )
            }
          />
        </Routes>
      </div>
    </Router>
  );
}

export default App;
