import postgres from "postgres";
const options = {
  max: 5,
  onnotice: () => {},
  prepare: false,
  idle_timeout: 10,
  connect_timeout: 8,
};
export const db =
  process.env.NODE_ENV === "test" && process.env.PQ_LOCAL_SOCKET
    ? postgres({
        ...options,
        host: process.env.PQ_LOCAL_SOCKET,
        port: Number(process.env.PQ_LOCAL_PORT),
        database: "postgres",
        username: "pqtest",
      })
    : postgres(process.env.DATABASE_URL, options);
export async function history(limit = 30) {
  return (
    await db`select payload from snapshots order by day desc limit ${limit}`
  ).map((r) => r.payload);
}
export async function budget(key, limit, period = 3600) {
  const [r] =
    await db`insert into usage_windows (id,bucket,n) values(${key},floor(extract(epoch from now())/${period}),1)
 on conflict(id,bucket) do update set n=usage_windows.n+1 returning n`;
  return r.n <= limit;
}
