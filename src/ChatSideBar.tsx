export interface User {
  _id: string;
  name: string;
  email: string;
}

interface ChatSidebarProps {
  users: User[];
  selectedUserId: string;
  onSelectUser: (userId: string) => void;
}

const ChatSidebar: React.FC<ChatSidebarProps> = ({
  users,
  selectedUserId,
  onSelectUser,
}) => {
  console.log("userlist", users);
  return (
    <div className="w-60 h-screen bg-white shadow-md flex flex-col p-2">
      <h2 className="text-lg font-bold mb-4">Chats</h2>
      <div className="flex-1 overflow-y-auto">
        {users.map((user) => (
          <div
            key={user._id}
            className={`flex items-center p-3 mb-2 rounded-lg cursor-pointer transition-colors ${
              selectedUserId === user._id
                ? "bg-blue-500 text-white"
                : "hover:bg-gray-100"
            }`}
            onClick={() => onSelectUser(user._id)}
          >
            <div className="w-10 h-10 bg-gray-300 rounded-full flex items-center justify-center text-white font-bold">
              {user.name[0].toUpperCase()}
            </div>
            <span className="ml-3 font-medium">{user.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ChatSidebar;
