"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/utils/supabase/client";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { motion } from "framer-motion";

type WeightLog = {
  id: string;
  created_at: string;
  weight: number;
};

export default function WeightView() {
  const [logs, setLogs] = useState<WeightLog[]>([]);
  const [currentWeight, setCurrentWeight] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    fetchLogs();
  }, []);

  const fetchLogs = async () => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL === 'https://placeholder.supabase.co') return;

    const { data } = await supabase
      .from("weight_logs")
      .select("*")
      .order("created_at", { ascending: true }); // older to newer for chart

    if (data) setLogs(data);
  };

  const handleSaveWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentWeight) return;
    setIsSubmitting(true);

    try {
      if (!process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL === 'https://placeholder.supabase.co') {
        alert("Supabase keys missing");
        return;
      }
      
      const numWeight = parseFloat(currentWeight);
      if (isNaN(numWeight)) return;

      // We should see if today already has a log, if so, update it, else insert
      const today = new Date();
      today.setHours(0,0,0,0);
      const todayStr = today.toISOString();

      // For simplicity, we just insert every time they log, or we could find today's log
      // Let's find today's log
      const { data: existingData } = await supabase
        .from('weight_logs')
        .select('id')
        .gte('created_at', todayStr)
        .limit(1)
        .single();
      
      if (existingData?.id) {
        await supabase.from("weight_logs").update({ weight: numWeight }).eq("id", existingData.id);
      } else {
        await supabase.from("weight_logs").insert({ weight: numWeight });
      }

      setCurrentWeight("");
      await fetchLogs();
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Prepare chart data
  const chartData = logs.map(l => ({
    date: new Date(l.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    weight: l.weight
  }));

  const lastWeight = logs.length > 0 ? logs[logs.length - 1].weight : null;
  const prevWeight = logs.length > 1 ? logs[logs.length - 2].weight : null;
  
  let diff = null;
  if (lastWeight && prevWeight) {
    diff = lastWeight - prevWeight;
  }

  return (
    <motion.div 
      className="weight-view container"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
    >
      <header className="header" style={{ justifyContent: 'center' }}>
        <h2>Suivi du Poids</h2>
      </header>

      <div className="macro-card main weight-input-card">
        <h3>Poids actuel</h3>
        {lastWeight !== null && (
          <div className="weight-display">
            <span className="macro-value" style={{ fontSize: '3rem' }}>{lastWeight} kg</span>
            {diff !== null && (
              <span className={`weight-diff ${diff > 0 ? 'diff-up' : 'diff-down'}`}>
                {diff > 0 ? '+' : ''}{(Math.round(diff * 10)/10)} kg
              </span>
            )}
          </div>
        )}

        <form onSubmit={handleSaveWeight} className="weight-form">
          <input 
            type="number" 
            step="0.1" 
            placeholder="Ex: 75.5" 
            value={currentWeight}
            onChange={(e) => setCurrentWeight(e.target.value)}
            className="glass-input weight-input"
          />
          <button type="submit" className="btn-primary" disabled={isSubmitting}>
            {isSubmitting ? '...' : 'Enregistrer'}
          </button>
        </form>
      </div>

      <div className="chart-container card-surface">
        <h3 style={{ marginBottom: '1rem' }}>Évolution</h3>
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height={250}>
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="colorWeight" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--accent-color)" stopOpacity={0.4}/>
                  <stop offset="95%" stopColor="var(--accent-color)" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <XAxis dataKey="date" stroke="var(--text-secondary)" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis domain={['auto', 'auto']} stroke="var(--text-secondary)" fontSize={12} tickLine={false} axisLine={false} />
              <Tooltip 
                contentStyle={{ backgroundColor: 'var(--surface-bg)', border: '1px solid var(--surface-border)', borderRadius: '12px' }}
                itemStyle={{ color: 'var(--accent-color)' }}
              />
              <Area type="monotone" dataKey="weight" stroke="var(--accent-color)" strokeWidth={3} fillOpacity={1} fill="url(#colorWeight)" />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <p className="empty-state">Entrez votre poids pour voir le graphique !</p>
        )}
      </div>
    </motion.div>
  );
}
