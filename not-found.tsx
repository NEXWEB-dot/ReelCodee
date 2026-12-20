import Link from "next/link";
import Shell from "@/components/Shell";

export default function NotFound() {
  return (
    <Shell>
      <main className="page-head" style={{ paddingBlock: "120px" }}>
        <h2>Scene not found</h2>
        <p>That page does not exist. Head back and make a story short.</p>
        <Link className="btn lg" href="/create">Create video <span className="arr" aria-hidden="true">→</span></Link>
      </main>
    </Shell>
  );
}
