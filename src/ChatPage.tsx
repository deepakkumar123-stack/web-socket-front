import React, { useEffect, useState } from "react";
import { Socket } from "socket.io-client";
import ChatBox from "./ChatBox";
import ChatSidebar from "./ChatSideBar";
import type { User } from "./ChatSideBar";
import { API_URL } from "./App";

interface ChatPageProps {
  socket: Socket;
}

const ChatPage: React.FC<ChatPageProps> = ({ socket }) => {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const userId = user?._id;

  const [users, setUsers] = useState<User[]>([]);
  const [selectedUser, setSelectedUser] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchUsers = async () => {
      setLoading(true);
      setError("");

      try {
        // const res = await fetch(`${API_URL}/auth`);
        const res = await fetch(`${API_URL}/auth`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "",
        });
        const contentType = res.headers.get("content-type");
        if (!contentType?.includes("application/json")) {
          const text = await res.text();
          console.error("Received non-JSON response:", text);
          setError("Invalid response from server");
          return;
        }

        const data = await res.json();
        const filtered = data.users.filter((u: User) => u._id !== userId);
        setUsers(filtered);
        if (filtered.length > 0) setSelectedUser(filtered[0]._id);
      } catch (err: any) {
        console.error("Error fetching users:", err);
        setError(err.message || "Failed to fetch users");
      } finally {
        setLoading(false);
      }
    };

    if (userId) fetchUsers();
  }, [userId]);

  if (!userId) return <p>Please login first</p>;

  return (
    <div className="flex h-screen">
      <ChatSidebar
        users={users}
        selectedUserId={selectedUser}
        onSelectUser={setSelectedUser}
      />
      <div className="flex-1 bg-gray-50">
        {loading ? (
          <p className="p-4">Loading users...</p>
        ) : error ? (
          <p className="p-4 text-red-500">{error}</p>
        ) : selectedUser ? (
          <ChatBox
            currentUserId={userId}
            otherUserId={selectedUser}
            socket={socket}
          />
        ) : (
          <p className="p-4">No users to chat with</p>
        )}
      </div>
    </div>
  );
};

export default ChatPage;
