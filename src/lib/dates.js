/** Today's calendar date in India ('YYYY-MM-DD'). Vercel runs in UTC, which is a day behind IST for 5.5 hours. */
export function todayInIndia(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now)
}
