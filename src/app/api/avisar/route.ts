import { handleSchedule } from "@vercel/schedules";
import { lembrar } from "@/lib/lembrete";

// Função privada: só o agendador da Vercel consegue chamar.
export const POST = handleSchedule(async () => {
  console.log("lembretes enviados:", await lembrar());
});
