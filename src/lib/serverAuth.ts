import type { NextApiRequest } from "next";
import { supabaseAdmin } from "@/lib/supabase-admin";

const ADMIN_EMAILS = ["acharyaomshah@gmail.com"];
const ADMIN_DOMAINS = ["@admin.divine"];

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email) || ADMIN_DOMAINS.some((domain) => email.endsWith(domain));
}

export async function verifyAdminRequest(req: NextApiRequest): Promise<{
  isAdmin: boolean;
  email?: string;
  userId?: string;
}> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return { isAdmin: false };
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    return { isAdmin: false };
  }

  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) {
      return { isAdmin: false };
    }

    const email = data.user.email;
    if (isAdminEmail(email)) {
      return { isAdmin: true, email, userId: data.user.id };
    }

    // Also check users table in case admin was granted in DB
    const { data: userRow } = await supabaseAdmin
      .from("users")
      .select("is_admin")
      .eq("id", data.user.id)
      .maybeSingle();

    if (userRow?.is_admin) {
      return { isAdmin: true, email, userId: data.user.id };
    }

    return { isAdmin: false, email, userId: data.user.id };
  } catch (err) {
    console.error("Admin token verification failed:", err);
    return { isAdmin: false };
  }
}

