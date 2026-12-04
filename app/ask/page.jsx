import Chat from "./chat";
export const metadata = { title: "Ask Bitcoin Agent" };
export default async function Page({ searchParams }) {
  const { q } = await searchParams;
  return (
    <div className="chat">
      <h1>Ask Bitcoin Agent</h1>
      <p className="intro">
        Ask about the code, a commit, or the migration process. Answers cite the
        public evidence the agent used.
      </p>
      <Chat initial={typeof q === "string" ? q.slice(0, 1500) : ""} />
    </div>
  );
}
