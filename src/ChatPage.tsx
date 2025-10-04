import React, { useEffect, useState } from "react";
import { Socket } from "socket.io-client";
import ChatBox from "./ChatBox";
import ChatSidebar from "./ChatSideBar";
import type { User } from "./ChatSideBar";
import { API_URL } from "./App";

interface ChatPageProps {
  socket: Socket;
  user: any;
}

const ChatPage: React.FC<ChatPageProps> = ({ socket, user }) => {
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
        const token = localStorage.getItem("token");
        const res = await fetch(`${API_URL}/auth`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        if (!res.ok) {
          throw new Error(`Failed to fetch users: ${res.status}`);
        }

        const data = await res.json();
        const filtered = data.users.filter((u: User) => u._id !== userId);
        setUsers(filtered);
        if (filtered.length > 0) setSelectedUser(filtered[0]._id);
      } catch (err: any) {
        console.error("Error fetching users:", err);
        setError(err.message || "Failed to fetch users");

        // Fallback to mock data if API fails
        const mockUsers: User[] = [
          { _id: "user1", name: "John Doe", email: "john@example.com" },
          { _id: "user2", name: "Jane Smith", email: "jane@example.com" },
          { _id: "user3", name: "Bob Johnson", email: "bob@example.com" },
        ].filter((u) => u._id !== userId);

        setUsers(mockUsers);
        if (mockUsers.length > 0) setSelectedUser(mockUsers[0]._id);
      } finally {
        setLoading(false);
      }
    };

    if (userId) {
      fetchUsers();
    }
  }, [userId]);

  if (!userId) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-red-500 text-lg">Please login first</p>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-gray-100">
      <ChatSidebar
        users={users}
        selectedUserId={selectedUser}
        onSelectUser={setSelectedUser}
        loading={loading}
        error={error}
      />
      <div className="flex-1 flex flex-col">
        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div>
              <p className="mt-2 text-gray-500">Loading users...</p>
            </div>
          </div>
        ) : error ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <p className="text-red-500 text-lg">{error}</p>
              <p className="text-gray-500 mt-2">Using demo data</p>
            </div>
          </div>
        ) : selectedUser ? (
          <ChatBox
            currentUserId={userId}
            otherUserId={selectedUser}
            socket={socket}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center text-gray-500">
              <div className="text-6xl mb-4">👥</div>
              <p className="text-xl">No users available</p>
              <p className="mt-2">Start by adding some contacts</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatPage;
