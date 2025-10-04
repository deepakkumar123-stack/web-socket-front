import React, { useEffect, useRef, useState } from "react";
import { Socket } from "socket.io-client";
import AudioCall from "./AudioCall";
import { API_URL } from "./App";
import type { User } from "./ChatSideBar";

interface Message {
  _id?: string;
  senderId: string;
  receiverId: string;
  text: string;
  createdAt?: string;
}

interface ChatBoxProps {
  currentUserId: string;
  otherUserId: string;
  socket: Socket;
}

const ChatBox: React.FC<ChatBoxProps> = ({
  currentUserId,
  otherUserId,
  socket,
}) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [otherUser, setOtherUser] = useState<User | null>(null);
  const [isSocketReady, setIsSocketReady] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () =>
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });

  // Initialize socket connection and room joining
  useEffect(() => {
    if (!socket || !currentUserId) return;

    console.log("🔌 Initializing socket for chat...");

    const handleConnect = () => {
      console.log("✅ Socket connected for chat, joining room:", currentUserId);
      socket.emit("join", currentUserId);
      setIsSocketReady(true);
    };

    const handleJoined = (data: any) => {
      console.log("✅ Joined chat room:", data.room);
    };

    // If already connected, join immediately
    if (socket.connected) {
      socket.emit("join", currentUserId);
      setIsSocketReady(true);
    }

    socket.on("connect", handleConnect);
    socket.on("joined", handleJoined);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("joined", handleJoined);
    };
  }, [socket, currentUserId]);

  // Fetch conversation
  useEffect(() => {
    const fetchConversation = async () => {
      try {
        console.log(
          "📨 Fetching conversation between:",
          currentUserId,
          "and",
          otherUserId
        );
        const res = await fetch(
          `${API_URL}/chat/conversation?user1=${currentUserId}&user2=${otherUserId}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({}),
          }
        );

        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`);
        }

        const data = await res.json();
        console.log("✅ Conversation data:", data);
        setMessages(data || []);
      } catch (err) {
        console.error("❌ Error fetching conversation:", err);
        setMessages([]);
      }
    };

    if (currentUserId && otherUserId) {
      fetchConversation();
    }
  }, [currentUserId, otherUserId]);

  // Setup message and typing listeners
  useEffect(() => {
    if (!socket) return;

    console.log("📡 Setting up chat listeners...");

    const handleReceiveMessage = (msg: Message) => {
      console.log("📩 Received message:", msg);
      setMessages((prev) => {
        // Avoid duplicates
        if (prev.some((m) => m._id === msg._id)) return prev;
        return [...prev, msg];
      });
    };

    const handleTyping = (userId: string) => {
      if (userId === otherUserId) {
        console.log("✍️ User is typing:", userId);
        setTyping(true);
        setTimeout(() => setTyping(false), 1000);
      }
    };

    socket.on("receiveMessage", handleReceiveMessage);
    socket.on("typing", handleTyping);

    return () => {
      socket.off("receiveMessage", handleReceiveMessage);
      socket.off("typing", handleTyping);
    };
  }, [socket, otherUserId]);

  // Scroll to bottom when messages update
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Fetch other user info
  useEffect(() => {
    const fetchUser = async () => {
      try {
        console.log("👤 Fetching user info for:", otherUserId);
        const res = await fetch(`${API_URL}/auth/${otherUserId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });

        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`);
        }

        const data = await res.json();
        console.log("✅ User data:", data);
        setOtherUser(data.user || data); // Handle different response structures
      } catch (err) {
        console.error("❌ Error fetching user:", err);
        setOtherUser(null);
      }
    };

    if (otherUserId) {
      fetchUser();
    }
  }, [otherUserId]);

  const sendMessage = () => {
    if (!input.trim() || !isSocketReady) return;

    const msg: Message = {
      senderId: currentUserId,
      receiverId: otherUserId,
      text: input.trim(),
    };

    console.log("📤 Sending message:", msg);
    socket.emit("sendMessage", msg);

    // Optimistically add to UI
    setMessages((prev) => [...prev, { ...msg, _id: Date.now().toString() }]);
    setInput("");
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value);

    // Emit typing indicator with throttling
    if (isSocketReady) {
      socket.emit("typing", otherUserId);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      sendMessage();
    }
  };

  return (
    <div className="flex flex-col flex-1 bg-gray-50 rounded-tl-2xl rounded-tr-2xl shadow-lg">
      {/* Header */}
      <div className="flex items-center justify-between p-4 bg-white border-b border-gray-200 rounded-tl-2xl rounded-tr-2xl">
        <div className="flex items-center space-x-3">
          <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center font-bold text-white text-lg shadow-md">
            {otherUser?.name?.[0]?.toUpperCase() ||
              otherUserId[0]?.toUpperCase() ||
              "U"}
          </div>
          <div className="flex flex-col">
            <span className="font-semibold text-gray-800">
              {otherUser?.name || otherUserId || "Loading..."}
            </span>
            <div className="flex items-center space-x-2 text-xs text-gray-500">
              <div
                className={`w-2 h-2 rounded-full ${
                  isSocketReady ? "bg-green-500" : "bg-gray-400"
                }`}
              ></div>
              <span>{isSocketReady ? "Online" : "Connecting..."}</span>
              {typing && (
                <span className="text-blue-500 italic">• typing...</span>
              )}
            </div>
          </div>
        </div>

        {/* Audio Call Component */}
        <div className="flex-shrink-0">
          <AudioCall
            socket={socket}
            currentUserId={currentUserId}
            friendId={otherUserId}
          />
        </div>
      </div>

      {/* Messages Container */}
      <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-gradient-to-b from-white to-gray-50">
        {messages.length === 0 ? (
          <div className="text-center text-gray-500 py-8">
            <div className="text-4xl mb-2">💬</div>
            <p>No messages yet</p>
            <p className="text-sm">
              Start a conversation with {otherUser?.name || otherUserId}
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg._id || Math.random()}
              className={`max-w-xs lg:max-w-md px-4 py-3 rounded-2xl break-words relative shadow-sm ${
                msg.senderId === currentUserId
                  ? "bg-gradient-to-r from-blue-500 to-blue-600 text-white ml-auto rounded-br-none"
                  : "bg-white text-gray-800 mr-auto rounded-bl-none border border-gray-200"
              }`}
            >
              <div className="mb-1">{msg.text}</div>
              {msg.createdAt && (
                <div
                  className={`text-xs ${
                    msg.senderId === currentUserId
                      ? "text-blue-100"
                      : "text-gray-400"
                  } text-right`}
                >
                  {new Date(msg.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>
              )}
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 flex items-center border-t border-gray-200 bg-white rounded-bl-2xl rounded-br-2xl">
        <input
          type="text"
          value={input}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={isSocketReady ? "Type a message..." : "Connecting..."}
          disabled={!isSocketReady}
          className="flex-1 p-4 rounded-full bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent disabled:bg-gray-200 disabled:cursor-not-allowed transition-all"
        />
        <button
          onClick={sendMessage}
          disabled={!input.trim() || !isSocketReady}
          className="ml-3 bg-blue-500 hover:bg-blue-600 disabled:bg-gray-400 disabled:cursor-not-allowed text-white p-3 rounded-full transition-all transform hover:scale-105 disabled:scale-100 shadow-md"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
            />
          </svg>
        </button>
      </div>

      {/* Debug Info (remove in production) */}
      {/* {process.env.NODE_ENV === "development" && (
        <div className="p-2 bg-gray-800 text-white text-xs">
          <div>Socket: {socket?.id || "Disconnected"}</div>
          <div>Ready: {isSocketReady ? "Yes" : "No"}</div>
          <div>Current User: {currentUserId}</div>
          <div>Other User: {otherUserId}</div>
        </div>
      )} */}
    </div>
  );
};

export default ChatBox;
