"use client";

import { useState } from "react";
import TrackerView from "@/components/TrackerView";
import WeightView from "@/components/WeightView";
import { Home as HomeIcon, Scale } from "lucide-react";

export default function Home() {
  const [activeTab, setActiveTab] = useState<'tracker' | 'weight'>('tracker');

  return (
    <div className="app-container">
      <div className="content-area">
        {activeTab === 'tracker' ? <TrackerView /> : <WeightView />}
      </div>

      <nav className="bottom-nav">
        <button 
          className={`nav-btn ${activeTab === 'tracker' ? 'active' : ''}`} 
          onClick={() => setActiveTab('tracker')}
        >
          <HomeIcon size={24} />
          <span>Tracker</span>
        </button>
        <button 
          className={`nav-btn ${activeTab === 'weight' ? 'active' : ''}`} 
          onClick={() => setActiveTab('weight')}
        >
          <Scale size={24} />
          <span>Poids</span>
        </button>
      </nav>
    </div>
  );
}
