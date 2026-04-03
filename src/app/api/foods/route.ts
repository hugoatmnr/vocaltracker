import { NextResponse } from 'next/server';
import { supabase } from '@/utils/supabase/client';

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const mealId = searchParams.get('mealId');
    const foodId = searchParams.get('foodId');

    if (!mealId || !foodId) {
      return NextResponse.json({ error: 'mealId and foodId required' }, { status: 400 });
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL === 'https://placeholder.supabase.co') {
      // Mock deletion success for local testing without DB
      return NextResponse.json({ success: true });
    }

    // Fetch the meal
    const { data: mealData, error: fetchError } = await supabase
      .from('meals')
      .select('*')
      .eq('id', mealId)
      .single();

    if (fetchError || !mealData) {
      console.error("Error fetching meal for deletion:", fetchError);
      return NextResponse.json({ error: 'Meal not found' }, { status: 404 });
    }

    const { foods } = mealData;
    
    // Find the food and filter it out
    const isLegacy = foodId.startsWith('legacy-');
    const legacyIndex = isLegacy ? parseInt(foodId.split('-')[1], 10) : -1;

    let foodToDelete = null;
    let newFoods = [];

    if (isLegacy) {
      foodToDelete = foods[legacyIndex];
      newFoods = foods.filter((_: any, idx: number) => idx !== legacyIndex);
    } else {
      foodToDelete = foods.find((f: any) => f.id === foodId);
      newFoods = foods.filter((f: any) => f.id !== foodId);
    }

    if (!foodToDelete) {
      return NextResponse.json({ error: 'Food not found in meal' }, { status: 404 });
    }

    // If no foods left, maybe delete the meal? Let's just update to empty foods array and 0 totals
    const new_total_calories = Math.max(0, mealData.total_calories - foodToDelete.calories);
    const new_total_protein = Math.max(0, mealData.total_protein - foodToDelete.protein);
    const splitCarbs = Math.max(0, mealData.total_carbs - foodToDelete.carbs);
    const splitFat = Math.max(0, mealData.total_fat - foodToDelete.fat);
    const splitSalt = Math.max(0, mealData.total_salt - foodToDelete.salt);
    const splitOmega3 = Math.max(0, mealData.total_omega3 - foodToDelete.omega3);

    const { error: updateError } = await supabase
      .from('meals')
      .update({
        foods: newFoods,
        total_calories: new_total_calories,
        total_protein: new_total_protein,
        total_carbs: splitCarbs,
        total_fat: splitFat,
        total_salt: splitSalt,
        total_omega3: splitOmega3,
      })
      .eq('id', mealId);

    if (updateError) {
      console.error("Error updating meal:", updateError);
      return NextResponse.json({ error: 'Failed to update record' }, { status: 500 });
    }

    return NextResponse.json({ success: true });

  } catch (err: any) {
    console.error('Delete API Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
