import { NextResponse } from 'next/server';
import { supabase } from '@/utils/supabase/client';
import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(req: Request) {
  try {
    const { mealId, foodId, newQuantity, foodName, originalFood } = await req.json();

    if (!mealId || !foodId || !newQuantity) {
      return NextResponse.json({ error: 'Missing parameters' }, { status: 400 });
    }

    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json({ error: 'OpenAI API key missing' }, { status: 500 });
    }

    // Call OpenAI to recalculate
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-2024-08-06",
      messages: [
        {
          role: "system",
          content: "You are a highly precise nutrition expert. The user is updating the quantity of a previously recorded food item. Recalculate its macros based on the new description. Make reasonable estimations."
        },
        {
          role: "user",
          content: `Food Name: ${foodName}\nOriginal Quantity/Macros: ${JSON.stringify(originalFood)}\n\nThe user wants to update the quantity to: "${newQuantity}".\n\nPlease return the recalculated macros for this new quantity.`
        }
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "updated_food",
          schema: {
            type: "object",
            properties: {
              calories: { type: "number" },
              protein: { type: "number" },
              carbs: { type: "number" },
              fat: { type: "number" },
              salt: { type: "number" },
              omega3: { type: "number" },
            },
            required: ["calories", "protein", "carbs", "fat", "salt", "omega3"],
            additionalProperties: false
          },
          strict: true
        }
      }
    });

    const parsedContent = completion.choices[0].message.content;
    if (!parsedContent) throw new Error("No completion");

    const newMacros = JSON.parse(parsedContent);

    // If Supabase is connected, update the meal row
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_URL !== 'https://placeholder.supabase.co') {
      const { data: mealData, error: fetchError } = await supabase
        .from('meals')
        .select('*')
        .eq('id', mealId)
        .single();
      
      if (fetchError || !mealData) throw new Error("Meal not found");

      let updated_foods = [];
      let total_calories = 0, total_protein = 0, total_carbs = 0, total_fat = 0, total_salt = 0, total_omega3 = 0;

      for (let f of mealData.foods) {
        let fProps = { ...f };
        if (f.id === foodId || f.id === `legacy-${foodId.replace('legacy-', '')}`) {
          fProps.quantity = newQuantity;
          fProps.calories = newMacros.calories;
          fProps.protein = newMacros.protein;
          fProps.carbs = newMacros.carbs;
          fProps.fat = newMacros.fat;
          fProps.salt = newMacros.salt;
          fProps.omega3 = newMacros.omega3;
        }

        updated_foods.push(fProps);
        
        total_calories += fProps.calories;
        total_protein += fProps.protein;
        total_carbs += fProps.carbs;
        total_fat += fProps.fat;
        total_salt += fProps.salt;
        total_omega3 += fProps.omega3;
      }

      await supabase.from('meals').update({
        foods: updated_foods,
        total_calories,
        total_protein,
        total_carbs,
        total_fat,
        total_salt,
        total_omega3
      }).eq('id', mealId);
    }

    return NextResponse.json({ success: true, macros: newMacros });

  } catch (err: any) {
    console.error(err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
