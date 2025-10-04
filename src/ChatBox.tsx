import React, { useEffect, useRef, useState } from "react";
import { Socket } from "socket.io-client";
import AudioCall from "./AudioCall";
import { API_URL } from "./App";
import type { User } from "./ChatSideBar";

interface Message {
  _id: string;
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

  // Initialize socket connection
  useEffect(() => {
    if (!socket || !currentUserId) return;

    const handleConnect = () => {
      socket.emit("join", currentUserId);
      setIsSocketReady(true);
    };

    const handleJoined = (data: any) => {
      console.log("✅ Joined chat room:", data.room);
    };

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
        const res = await fetch(
          `${API_URL}/chat/conversation?user1=${currentUserId}&user2=${otherUserId}`,
          {
            method: "GET",
            headers: { "Content-Type": "application/json" },
          }
        );

        if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);

        const data = await res.json();
        console.log("✅ Loaded messages:", data);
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

  // Setup message listeners - SIMPLIFIED
  useEffect(() => {
    if (!socket) return;

    const handleReceiveMessage = (msg: Message) => {
      console.log("📩 Received message:", msg);

      setMessages((prev) => {
        // Remove any temporary message with the same text from current user
        const filtered = prev.filter(
          (m) =>
            !(
              m._id.startsWith("temp-") &&
              m.text === msg.text &&
              m.senderId === currentUserId
            )
        );

        // Check if message already exists
        if (filtered.some((m) => m._id === msg._id)) {
          return filtered;
        }

        return [...filtered, msg];
      });
    };

    const handleTyping = (userId: string) => {
      if (userId === otherUserId) {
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
  }, [socket, otherUserId, currentUserId]);

  // Scroll to bottom when messages update
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Fetch other user info
  useEffect(() => {
    const fetchUser = async () => {
      try {
        const res = await fetch(`${API_URL}/auth/${otherUserId}`, {
          method: "GET",
          headers: { "Content-Type": "application/json" },
        });

        if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);

        const data = await res.json();
        setOtherUser(data.user || data);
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

    const tempId = `temp-${Date.now()}`;
    const tempMsg: Message = {
      _id: tempId,
      senderId: currentUserId,
      receiverId: otherUserId,
      text: input.trim(),
    };

    console.log("📤 Sending message:", tempMsg);
    socket.emit("sendMessage", {
      senderId: currentUserId,
      receiverId: otherUserId,
      text: input.trim(),
    });

    // Optimistically add to UI with temporary ID
    setMessages((prev) => [...prev, tempMsg]);
    setInput("");
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value);
    if (isSocketReady) {
      socket.emit("typing", otherUserId);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      sendMessage();
    }
  };

  const isTempMessage = (msg: Message) => msg._id.startsWith("temp-");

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
              key={msg._id}
              className={`max-w-xs lg:max-w-md px-6 py-4 rounded-3xl break-words relative shadow-sm transition-all ${
                msg.senderId === currentUserId
                  ? "bg-gradient-to-r from-blue-500 to-blue-600 text-white ml-auto rounded-br-none transform hover:scale-105"
                  : "bg-gray-100 text-gray-800 mr-auto rounded-bl-none border border-gray-200 transform hover:scale-105"
              } ${
                isTempMessage(msg) ? "opacity-70 animate-pulse" : "opacity-100"
              }`}
            >
              <div className="text-lg mb-2">{msg.text}</div>
              <div
                className={`text-xs ${
                  msg.senderId === currentUserId
                    ? "text-blue-100"
                    : "text-gray-500"
                } text-right flex items-center justify-end space-x-1`}
              >
                {msg.createdAt ? (
                  <>
                    <span>
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    {isTempMessage(msg) && (
                      <span className="text-blue-200">• Sending...</span>
                    )}
                  </>
                ) : (
                  <span className="text-blue-200">Sending...</span>
                )}
              </div>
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
    </div>
  );
};

export default ChatBox;
