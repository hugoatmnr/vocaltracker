"use client";

import { useState, useEffect } from "react";
import { Mic, Square, ChevronLeft, ChevronRight, Activity, Trash2, Edit2, Target } from "lucide-react";
import { useAudioRecorder } from "@/hooks/useAudioRecorder";
import { supabase } from "@/utils/supabase/client";
import { motion, AnimatePresence } from "framer-motion";

export type Food = {
  id: string;
  meal_id: string;
  meal_created_at: string;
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

type UserSettings = {
  daily_calories_goal: number;
  protein_goal: number;
  carbs_goal: number;
  fat_goal: number;
} | null;

export default function TrackerView() {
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

  const [settings, setSettings] = useState<UserSettings>(null);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  
  const [editingFood, setEditingFood] = useState<Food | null>(null);
  const [editQuantity, setEditQuantity] = useState("");
  const [isUpdatingFood, setIsUpdatingFood] = useState(false);

  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    fetchSettings();
    fetchDataForDate(currentDate);
  }, [currentDate]);

  const fetchSettings = async () => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL === 'https://placeholder.supabase.co') return;
    const { data } = await supabase.from('user_settings').select('*').limit(1).single();
    if (data) setSettings(data);
  };

  const saveSettings = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL === 'https://placeholder.supabase.co') return setIsSettingsModalOpen(false);
    
    const formData = new FormData(e.currentTarget);
    const newSettings = {
      daily_calories_goal: Number(formData.get('calories')),
      protein_goal: Number(formData.get('protein')),
      carbs_goal: Number(formData.get('carbs')),
      fat_goal: Number(formData.get('fat')),
    };

    const { data } = await supabase.from('user_settings').select('id').limit(1).single();
    if (data?.id) {
      await supabase.from('user_settings').update(newSettings).eq('id', data.id);
    } else {
      await supabase.from('user_settings').insert(newSettings);
    }
    setSettings(newSettings);
    setIsSettingsModalOpen(false);
  };

  const fetchDataForDate = async (date: Date) => {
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
              meal_id: meal.id,
              meal_created_at: meal.created_at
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

      if (!res.ok) throw new Error("Failed to process audio");

      const data = await res.json();
      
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
      console.error("Error processing:", error);
      alert("Failed to process audio. Ensure your OPENAI_API_KEY is set in .env.local");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDeleteFood = async (mealId: string, foodId: string, foodItem: Food) => {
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
      if (!res.ok) throw new Error('Failed to delete');
    } catch (err) {
      console.error(err);
      fetchDataForDate(currentDate); 
    }
  };

  const handleUpdateFoodSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFood || !editQuantity) return;
    setIsUpdatingFood(true);

    try {
      const res = await fetch('/api/foods/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mealId: editingFood.meal_id,
          foodId: editingFood.id,
          newQuantity: editQuantity,
          foodName: editingFood.name,
          originalFood: editingFood
        })
      });

      if (!res.ok) throw new Error("Update failed");

      // We just refresh the whole day to sync everything cleanly
      await fetchDataForDate(currentDate);
      setEditingFood(null);
    } catch (err) {
      console.error(err);
      alert("Erreur lors de la modification");
    } finally {
      setIsUpdatingFood(false);
    }
  };

  const changeDate = (days: number) => {
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() + days);
    setCurrentDate(newDate);
  };

  // Group foods into periods
  const morningFoods = foods.filter(f => {
    const hours = new Date(f.meal_created_at || new Date()).getHours();
    return hours >= 4 && hours < 12;
  });
  const lunchFoods = foods.filter(f => {
    const hours = new Date(f.meal_created_at || new Date()).getHours();
    return hours >= 12 && hours < 18;
  });
  const dinnerFoods = foods.filter(f => {
    const hours = new Date(f.meal_created_at || new Date()).getHours();
    return hours >= 18 || hours < 4;
  });

  const renderFoodItem = (food: Food) => (
    <motion.div 
      className="food-item-wrapper"
      key={food.id}
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -100 }}
    >
      <div className="swipe-delete-background">
        <Trash2 size={24} color="#fff" />
      </div>
      <motion.div 
        className="food-item card-surface"
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0.5, right: 0 }}
        onDragEnd={(e, { offset }) => {
          if (offset.x < -100) {
            handleDeleteFood(food.meal_id, food.id, food);
          }
        }}
        onClick={() => { setEditingFood(food); setEditQuantity(food.quantity); }}
      >
        <div className="food-item-header">
          <div className="food-item-info">
            <h4>
              {food.name} 
              <span className={`confidence-badge confidence-${food.confidence}`}>{food.confidence}</span>
            </h4>
            <p>{food.quantity}</p>
          </div>
          <div className="food-item-stats">
            <div className="food-calories">{Math.round(food.calories)} kcal</div>
            <div className="swipe-hint">← Swipe to delete</div>
          </div>
        </div>
        <div className="food-badges">
          <span className="food-badge">🥩 {food.protein}g</span>
          <span className="food-badge">🌾 {food.carbs}g</span>
          <span className="food-badge">🧈 {food.fat}g</span>
          <span className="food-badge">🧂 {food.salt}g</span>
          <span className="food-badge">🐟 {food.omega3}g</span>
        </div>
      </motion.div>
    </motion.div>
  );

  return (
    <div className="tracker-view">
      {isProcessing && (
        <div className="loading-overlay">
          <div className="spinner"></div>
          <h2>AI is estimating your meal...</h2>
        </div>
      )}

      {/* Editing Modal */}
      <AnimatePresence>
        {editingFood && (
          <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="modal-content" initial={{ y: 50 }} animate={{ y: 0 }} exit={{ y: 50 }}>
              <h3>Modifier "{editingFood.name}"</h3>
              <p className="modal-desc">Saisissez la nouvelle quantité. L'IA recalculera automatiquement tous les macros.</p>
              <form onSubmit={handleUpdateFoodSubmit}>
                <input 
                  type="text" 
                  value={editQuantity} 
                  onChange={e => setEditQuantity(e.target.value)} 
                  className="glass-input"
                  autoFocus
                />
                <div className="modal-actions">
                  <button type="button" className="btn-secondary" onClick={() => setEditingFood(null)}>Annuler</button>
                  <button type="submit" className="btn-primary" disabled={isUpdatingFood}>
                    {isUpdatingFood ? 'Recalcul...' : 'Mettre à jour'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}

        {isSettingsModalOpen && (
          <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="modal-content" initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}>
              <h3>Objectifs Journaliers</h3>
              <form onSubmit={saveSettings} className="settings-form">
                <label>
                  <span>Calories Max</span>
                  <input type="number" name="calories" defaultValue={settings?.daily_calories_goal || 2000} className="glass-input" />
                </label>
                <div className="macros-inputs">
                  <label>
                    <span>Protéines (g)</span>
                    <input type="number" name="protein" defaultValue={settings?.protein_goal || 150} className="glass-input" />
                  </label>
                  <label>
                    <span>Glucides (g)</span>
                    <input type="number" name="carbs" defaultValue={settings?.carbs_goal || 200} className="glass-input" />
                  </label>
                  <label>
                    <span>Lipides (g)</span>
                    <input type="number" name="fat" defaultValue={settings?.fat_goal || 70} className="glass-input" />
                  </label>
                </div>
                <div className="modal-actions">
                  <button type="button" className="btn-secondary" onClick={() => setIsSettingsModalOpen(false)}>Annuler</button>
                  <button type="submit" className="btn-primary">Enregistrer</button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <header className="header">
        <div className="date-selector">
          <button className="icon-button" onClick={() => changeDate(-1)}><ChevronLeft size={24} /></button>
          <h2>{isMounted ? currentDate.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : ""}</h2>
          <button className="icon-button" onClick={() => changeDate(1)} disabled={new Date().toDateString() === currentDate.toDateString()}>
            <ChevronRight size={24} />
          </button>
        </div>
        <button className="icon-button" onClick={() => setIsSettingsModalOpen(true)}>
          <Target size={24} color="var(--accent-color)" />
        </button>
      </header>

      <section className="macros-grid">
        <div className="macro-card main">
          <span className="macro-label">Calories</span>
          <div className="calories-main-display">
            <span className="macro-value">{Math.round(totals.total_calories)}</span>
            {settings && (
              <span className="goal-value">/ {settings.daily_calories_goal}</span>
            )}
          </div>
          {settings && (
            <div className="progress-bar">
              <div 
                className="progress-fill" 
                style={{ width: `${Math.min(100, (totals.total_calories / settings.daily_calories_goal) * 100)}%` }}
              ></div>
            </div>
          )}
        </div>
        
        <div className="macro-card"><span className="macro-label">Protein</span><span className="macro-value">{Math.round(totals.total_protein)}g</span></div>
        <div className="macro-card"><span className="macro-label">Carbs</span><span className="macro-value">{Math.round(totals.total_carbs)}g</span></div>
        <div className="macro-card"><span className="macro-label">Fat</span><span className="macro-value">{Math.round(totals.total_fat)}g</span></div>
        <div className="macro-card"><span className="macro-label">Salt</span><span className="macro-value">{Math.round(totals.total_salt * 10) / 10}g</span></div>
        <div className="macro-card"><span className="macro-label">Omega 3</span><span className="macro-value">{Math.round(totals.total_omega3 * 10) / 10}g</span></div>
      </section>

      <div className="record-container">
        <button className={`record-button ${isRecording ? 'recording' : ''}`} onClick={handleRecordClick}>
          {isRecording ? <Square size={32} fill="currentColor" /> : <Mic size={32} />}
        </button>
      </div>

      <section className="foods-list-container">
        {foods.length === 0 ? (
          <p className="empty-state">Aucun repas aujourd'hui.</p>
        ) : (
          <div className="meal-periods">
            {morningFoods.length > 0 && (
              <div className="meal-period">
                <h3>🌅 Petit Déjeuner</h3>
                <div className="foods-list">{morningFoods.map(renderFoodItem)}</div>
              </div>
            )}
            
            {lunchFoods.length > 0 && (
              <div className="meal-period">
                <h3>☀️ Déjeuner</h3>
                <div className="foods-list">{lunchFoods.map(renderFoodItem)}</div>
              </div>
            )}
            
            {dinnerFoods.length > 0 && (
              <div className="meal-period">
                <h3>🌙 Dîner</h3>
                <div className="foods-list">{dinnerFoods.map(renderFoodItem)}</div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
