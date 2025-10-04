import React, { useEffect, useRef, useState } from "react";
import { Socket } from "socket.io-client";
import AudioCall from "./AudioCall";
import { API_URL } from "./App";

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
  const [otherUser, setOtherUser] = useState<any>(null);
  const [isSocketReady, setIsSocketReady] = useState(false);
  const [loading, setLoading] = useState(true);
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
        const token = localStorage.getItem("token");
        console.log(
          "📨 Fetching conversation between:",
          currentUserId,
          "and",
          otherUserId
        );

        const res = await fetch(
          `${API_URL}/chat/conversation?user1=${currentUserId}&user2=${otherUserId}`,
          {
            method: "GET",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (res.ok) {
          const data = await res.json();
          console.log("✅ Conversation data:", data);
          setMessages(data || []);
        } else {
          console.warn("❌ Could not fetch conversation, using empty messages");
          setMessages([]);
        }
      } catch (err) {
        console.error("❌ Error fetching conversation:", err);
        setMessages([]);
      } finally {
        setLoading(false);
      }
    };

    if (currentUserId && otherUserId) {
      fetchConversation();
    }
  }, [currentUserId, otherUserId]);

  // Fetch other user info
  useEffect(() => {
    const fetchUser = async () => {
      try {
        const token = localStorage.getItem("token");
        console.log("👤 Fetching user info for:", otherUserId);

        const res = await fetch(`${API_URL}/auth/${otherUserId}`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        if (res.ok) {
          const data = await res.json();
          console.log("✅ User data:", data);
          setOtherUser(data.user || data);
        } else {
          // Fallback to basic user info
          setOtherUser({
            _id: otherUserId,
            name: `User ${otherUserId}`,
            email: "user@example.com",
          });
        }
      } catch (err) {
        console.error("❌ Error fetching user:", err);
        // Fallback to basic user info
        setOtherUser({
          _id: otherUserId,
          name: `User ${otherUserId}`,
          email: "user@example.com",
        });
      }
    };

    if (otherUserId) {
      fetchUser();
    }
  }, [otherUserId]);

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

  if (loading) {
    return (
      <div className="flex flex-col flex-1 bg-white rounded-l-2xl shadow-xl">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div>
            <p className="mt-2 text-gray-500">Loading conversation...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 bg-white rounded-l-2xl shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between p-6 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-tl-2xl">
        <div className="flex items-center space-x-4">
          <div className="w-14 h-14 bg-white bg-opacity-20 rounded-full flex items-center justify-center font-bold text-white text-xl shadow-lg">
            {otherUser?.name?.[0]?.toUpperCase() || "U"}
          </div>
          <div className="flex flex-col">
            <span className="font-bold text-xl">
              {otherUser?.name || `User ${otherUserId}`}
            </span>
            <div className="flex items-center space-x-2 text-blue-100">
              <div
                className={`w-3 h-3 rounded-full ${
                  isSocketReady ? "bg-green-400" : "bg-yellow-400"
                } animate-pulse`}
              ></div>
              <span className="text-sm">
                {isSocketReady ? "Online" : "Connecting..."}
              </span>
              {typing && (
                <span className="text-sm italic bg-white bg-opacity-20 px-2 py-1 rounded-full">
                  typing...
                </span>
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
      <div className="flex-1 p-6 overflow-y-auto space-y-4 bg-gradient-to-b from-gray-50 to-white">
        {messages.length === 0 ? (
          <div className="text-center text-gray-500 py-12">
            <div className="text-6xl mb-4">💬</div>
            <p className="text-xl font-semibold mb-2">No messages yet</p>
            <p className="text-gray-600">
              Start a conversation with{" "}
              {otherUser?.name || `User ${otherUserId}`}
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg._id || Math.random()}
              className={`max-w-xs lg:max-w-md px-6 py-4 rounded-3xl break-words relative shadow-sm transition-all ${
                msg.senderId === currentUserId
                  ? "bg-gradient-to-r from-blue-500 to-blue-600 text-white ml-auto rounded-br-none transform hover:scale-105"
                  : "bg-gray-100 text-gray-800 mr-auto rounded-bl-none border border-gray-200 transform hover:scale-105"
              }`}
            >
              <div className="text-lg mb-2">{msg.text}</div>
              {msg.createdAt && (
                <div
                  className={`text-xs ${
                    msg.senderId === currentUserId
                      ? "text-blue-100"
                      : "text-gray-500"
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
      <div className="p-6 flex items-center border-t border-gray-200 bg-white rounded-bl-2xl">
        <input
          type="text"
          value={input}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={
            isSocketReady
              ? `Message ${otherUser?.name || "user"}...`
              : "Connecting..."
          }
          disabled={!isSocketReady}
          className="flex-1 p-4 rounded-2xl bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent disabled:bg-gray-200 disabled:cursor-not-allowed transition-all text-lg border-2 border-transparent focus:border-blue-300"
        />
        <button
          onClick={sendMessage}
          disabled={!input.trim() || !isSocketReady}
          className="ml-4 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 disabled:from-gray-400 disabled:to-gray-500 text-white p-4 rounded-2xl transition-all transform hover:scale-105 disabled:scale-100 shadow-lg disabled:shadow-none"
        >
          <svg
            className="w-6 h-6"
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
    </div>
  );
};

export default ChatBox;
