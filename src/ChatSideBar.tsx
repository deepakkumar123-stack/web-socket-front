import React from "react";

export interface User {
  _id: string;
  name: string;
  email: string;
}

interface ChatSidebarProps {
  users: User[];
  selectedUserId: string;
  onSelectUser: (userId: string) => void;
  loading?: boolean;
  error?: string;
}

const ChatSidebar: React.FC<ChatSidebarProps> = ({
  users,
  selectedUserId,
  onSelectUser,
  loading = false,
  error = "",
}) => {
  if (loading) {
    return (
      <div className="w-80 bg-white shadow-lg flex flex-col">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-2xl font-bold text-gray-800">Chats</h2>
        </div>
        <div className="flex-1 p-4 space-y-3">
          {[...Array(3)].map((_, i) => (
            <div
              key={i}
              className="flex items-center p-4 bg-gray-100 rounded-xl animate-pulse"
            >
              <div className="w-12 h-12 bg-gray-300 rounded-full"></div>
              <div className="ml-4 flex-1">
                <div className="h-4 bg-gray-300 rounded w-3/4 mb-2"></div>
                <div className="h-3 bg-gray-300 rounded w-1/2"></div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-80 bg-white shadow-lg flex flex-col">
      <div className="p-6 border-b border-gray-200">
        <h2 className="text-2xl font-bold text-gray-800">Chats</h2>
        <p className="text-gray-600 text-sm mt-2">
          {users.length} {users.length === 1 ? "contact" : "contacts"}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {error && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-4">
            <p className="text-yellow-800 text-sm">{error}</p>
          </div>
        )}

        {users.map((user) => (
          <div
            key={user._id}
            className={`flex items-center p-4 mb-3 rounded-xl cursor-pointer transition-all ${
              selectedUserId === user._id
                ? "bg-blue-500 text-white shadow-md"
                : "bg-gray-50 hover:bg-gray-100 border border-gray-200"
            }`}
            onClick={() => onSelectUser(user._id)}
          >
            <div className="w-12 h-12 bg-gradient-to-br from-blue-400 to-purple-500 rounded-full flex items-center justify-center text-white font-bold text-lg shadow-sm">
              {user.name[0].toUpperCase()}
            </div>
            <div className="ml-4 flex-1">
              <h3 className="font-semibold">{user.name}</h3>
              <p
                className={`text-sm ${
                  selectedUserId === user._id
                    ? "text-blue-100"
                    : "text-gray-500"
                }`}
              >
                {user.email}
              </p>
            </div>
            {selectedUserId === user._id && (
              <div className="w-3 h-3 bg-green-400 rounded-full animate-pulse"></div>
            )}
          </div>
        ))}

        {users.length === 0 && !error && (
          <div className="text-center text-gray-500 py-8">
            <div className="text-4xl mb-2">👥</div>
            <p>No contacts available</p>
            <p className="text-sm mt-1">Users will appear here</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatSidebar;
