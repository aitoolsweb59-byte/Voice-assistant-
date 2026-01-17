
import React from 'react';

const Header: React.FC = () => {
  return (
    <header className="py-8 px-8 flex justify-between items-start">
      <div className="flex flex-col">
        <h1 className="text-3xl font-extrabold tracking-tighter text-white">
          THE COLD <span className="text-gray-500">RATIONALIST</span>
        </h1>
        <div className="flex items-center gap-2 mt-1">
          <div className="h-[1px] w-8 bg-gray-800" />
          <span className="text-[10px] uppercase tracking-[0.4em] text-gray-600 font-semibold">The Mirror of Truth</span>
        </div>
      </div>
      <div className="hidden md:block">
        <div className="bg-gray-900/50 border border-gray-800 px-4 py-2 rounded-full">
          <p className="text-[10px] text-gray-400 font-medium leading-tight max-w-[180px]">
            "Truth is not an insult; it is just data. Accept the reality you are ignoring."
          </p>
        </div>
      </div>
    </header>
  );
};

export default Header;
