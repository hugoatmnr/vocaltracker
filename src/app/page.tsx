"use client";

import { useState, useEffect } from "react";
import { Mic, Square, ChevronLeft, ChevronRight, Activity, Trash2 } from "lucide-react";
import { useAudioRecorder } from "@/hooks/useAudioRecorder";
import { supabase } from "@/utils/supabase/client";

type Food = {
  id: string;
  meal_id: string;
  name: string;
  quantity: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  salt: number;
  omega3: number;
  confidence: "high" | "medium" | "low";
};

type Totals = {
  total_calories: number;
  total_protein: number;
  total_carbs: number;
  total_fat: number;
  total_salt: number;
  total_omega3: number;
};

export default function Home() {
  const { isRecording, startRecording, stopRecording } = useAudioRecorder();
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentDate, setCurrentDate] = useState(new Date());
  
  const [foods, setFoods] = useState<Food[]>([]);
  const [totals, setTotals] = useState<Totals>({
    total_calories: 0,
    total_protein: 0,
    total_carbs: 0,
    total_fat: 0,
    total_salt: 0,
    total_omega3: 0,
  });

  const fetchDataForDate = async (date: Date) => {
    // If Supabase keys aren't configured yet, we just bypass fetching
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL === 'https://placeholder.supabase.co') return;

    try {
      const startOfDay = new Date(date);
      startOfDay.setHours(0, 0, 0, 0);
      
      const endOfDay = new Date(date);
      endOfDay.setHours(23, 59, 59, 999);

      const { data, error } = await supabase
        .from("meals")
        .select("*")
        .gte("created_at", startOfDay.toISOString())
        .lte("created_at", endOfDay.toISOString());

      if (error) {
        console.error("Error fetching data:", error);
        return;
      }

      if (data && data.length > 0) {
        let aggTotals = {
          total_calories: 0,
          total_protein: 0,
          total_carbs: 0,
          total_fat: 0,
          total_salt: 0,
          total_omega3: 0,
        };
        let allFoods: Food[] = [];

        data.forEach(meal => {
          aggTotals.total_calories += meal.total_calories;
          aggTotals.total_protein += Number(meal.total_protein);
          aggTotals.total_carbs += Number(meal.total_carbs);
          aggTotals.total_fat += Number(meal.total_fat);
          aggTotals.total_salt += Number(meal.total_salt);
          aggTotals.total_omega3 += Number(meal.total_omega3);
          
          if (meal.foods) {
            const mapped = meal.foods.map((f: any, idx: number) => ({
              ...f,
              id: f.id || `legacy-${idx}`,
              meal_id: meal.id
            }));
            allFoods = [...allFoods, ...mapped];
          }
        });

        setTotals(aggTotals);
        setFoods(allFoods);
      } else {
        setTotals({ total_calories: 0, total_protein: 0, total_carbs: 0, total_fat: 0, total_salt: 0, total_omega3: 0 });
        setFoods([]);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    fetchDataForDate(currentDate);
  }, [currentDate]);

  const handleRecordClick = async () => {
    if (isRecording) {
      const audioBlob = await stopRecording();
      if (audioBlob) {
        await processAudio(audioBlob);
      }
    } else {
      await startRecording();
    }
  };

  const processAudio = async (blob: Blob) => {
    setIsProcessing(true);
    try {
      const formData = new FormData();
      formData.append("audio", blob);

      const res = await fetch("/api/ingest", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        throw new Error("Failed to process audio");
      }

      const data = await res.json();
      
      // Update local state by appending to current day
      setTotals(prev => ({
        total_calories: prev.total_calories + data.totals.total_calories,
        total_protein: prev.total_protein + data.totals.total_protein,
        total_carbs: prev.total_carbs + data.totals.total_carbs,
        total_fat: prev.total_fat + data.totals.total_fat,
        total_salt: prev.total_salt + data.totals.total_salt,
        total_omega3: prev.total_omega3 + data.totals.total_omega3,
      }));
      setFoods(prev => [...prev, ...data.foods]);

    } catch (error) {
      console.error("Error processing audio:", error);
      alert("Failed to process audio. Ensure your OPENAI_API_KEY is set in .env.local");
    } finally {
      setIsProcessing(false);
    }
  };

  const changeDate = (days: number) => {
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() + days);
    setCurrentDate(newDate);
  };

  const handleDeleteFood = async (mealId: string, foodId: string, foodItem: Food) => {
    // Optimistic unmount
    setFoods(prev => prev.filter(f => f.id !== foodId));
    setTotals(prev => ({
      total_calories: Math.max(0, prev.total_calories - foodItem.calories),
      total_protein: Math.max(0, prev.total_protein - foodItem.protein),
      total_carbs: Math.max(0, prev.total_carbs - foodItem.carbs),
      total_fat: Math.max(0, prev.total_fat - foodItem.fat),
      total_salt: Math.max(0, prev.total_salt - foodItem.salt),
      total_omega3: Math.max(0, prev.total_omega3 - foodItem.omega3),
    }));

    try {
      const res = await fetch(`/api/foods?mealId=${mealId}&foodId=${foodId}`, { method: 'DELETE' });
      if (!res.ok) {
        throw new Error('Failed to delete');
      }
    } catch (err) {
      console.error(err);
      fetchDataForDate(currentDate); // resync
    }
  };

  return (
    <main className="container">
      {isProcessing && (
        <div className="loading-overlay">
          <div className="spinner"></div>
          <h2>AI is estimating your meal...</h2>
        </div>
      )}

      <header className="header">
        <div className="date-selector">
          <button className="icon-button" onClick={() => changeDate(-1)}>
            <ChevronLeft size={24} />
          </button>
          <h2>{isMounted ? currentDate.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : ""}</h2>
          <button className="icon-button" onClick={() => changeDate(1)} disabled={new Date().toDateString() === currentDate.toDateString()}>
            <ChevronRight size={24} />
          </button>
        </div>
        <Activity size={24} color="var(--accent-color)" />
      </header>

      <section className="macros-grid">
        <div className="macro-card main">
          <span className="macro-label">Calories</span>
          <span className="macro-value">{Math.round(totals.total_calories)}</span>
        </div>
        
        <div className="macro-card">
          <span className="macro-label">Protein</span>
          <span className="macro-value">{Math.round(totals.total_protein)}g</span>
        </div>
        
        <div className="macro-card">
          <span className="macro-label">Carbs</span>
          <span className="macro-value">{Math.round(totals.total_carbs)}g</span>
        </div>
        
        <div className="macro-card">
          <span className="macro-label">Fat</span>
          <span className="macro-value">{Math.round(totals.total_fat)}g</span>
        </div>

        <div className="macro-card">
          <span className="macro-label">Salt</span>
          <span className="macro-value">{Math.round(totals.total_salt * 10) / 10}g</span>
        </div>

        <div className="macro-card">
          <span className="macro-label">Omega 3</span>
          <span className="macro-value">{Math.round(totals.total_omega3 * 10) / 10}g</span>
        </div>
      </section>

      <div className="record-container">
        <button 
          className={`record-button ${isRecording ? 'recording' : ''}`}
          onClick={handleRecordClick}
          aria-label={isRecording ? "Stop recording" : "Start recording"}
        >
          {isRecording ? <Square size={32} fill="currentColor" /> : <Mic size={32} />}
        </button>
      </div>

      <section className="foods-list">
        <h3>Today's log</h3>
        {foods.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)', textAlign: 'center', marginTop: '1rem' }}>
            No foods tracked yet. Tap the mic and say what you ate!
          </p>
        ) : (
          foods.map((food, index) => (
            <div className="food-item" key={food.id || index}>
              <div className="food-item-header">
                <div className="food-item-info">
                  <h4>
                    {food.name} 
                    <span className={`confidence-badge confidence-${food.confidence}`}>
                      {food.confidence}
                    </span>
                  </h4>
                  <p>{food.quantity}</p>
                </div>
                
                <div className="food-item-stats">
                  <div className="food-calories">{Math.round(food.calories)} kcal</div>
                  {food.id && food.meal_id && (
                    <button 
                      className="delete-food-btn" 
                      onClick={() => handleDeleteFood(food.meal_id, food.id, food)}
                      title="Delete food"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
              <div className="food-badges">
                <span className="food-badge">🥩 {food.protein}g</span>
                <span className="food-badge">🌾 {food.carbs}g</span>
                <span className="food-badge">🧈 {food.fat}g</span>
                <span className="food-badge">🧂 {food.salt}g</span>
                <span className="food-badge">🐟 {food.omega3}g</span>
              </div>
            </div>
          ))
        )}
      </section>
    </main>
  );
}
