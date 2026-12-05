// Timezone helper (matches WhatsApp_Automation Asia/Kolkata)

export function getLocalTodayStr() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}
