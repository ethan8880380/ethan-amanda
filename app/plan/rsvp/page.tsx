import { redirect } from "next/navigation";

// Replies now live on Invites (the "Replied" stage).
export default function RsvpPage() {
  redirect("/plan/invites?stage=replied");
}
