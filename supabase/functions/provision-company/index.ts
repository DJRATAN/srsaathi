import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/* ─────────────────────────────────────────────────────────
   CORS Headers
───────────────────────────────────────────────────────── */
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/* ─────────────────────────────────────────────────────────
   Handler
───────────────────────────────────────────────────────── */
serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  // ── Parse body ──────────────────────────────────────────
  let body: {
    name: string;
    slug?: string;
    email?: string;
    phone?: string;
    address?: string;
    theme_color?: string;
    admin_name: string;
    admin_email: string;
    admin_password: string;
  };

  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const {
    name,
    slug,
    email,
    phone,
    address,
    theme_color,
    admin_name,
    admin_email,
    admin_password,
  } = body;

  // ── Validate required fields ─────────────────────────────
  if (!name?.trim()) {
    return json({ error: "Organization name is required." }, 400);
  }
  if (!admin_email?.trim()) {
    return json({ error: "Admin email is required." }, 400);
  }
  if (!admin_password || admin_password.length < 8) {
    return json({ error: "Admin password must be at least 8 characters." }, 400);
  }
  if (!admin_name?.trim()) {
    return json({ error: "Admin name is required." }, 400);
  }

  // ── Create Supabase admin client ─────────────────────────
  const supabaseAdmin = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );

  // ── Derive slug ──────────────────────────────────────────
  const derivedSlug =
    slug?.trim() ||
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

  // ── Step 1: Create the company ───────────────────────────
  const { data: company, error: companyError } = await supabaseAdmin
    .from("companies")
    .insert([
      {
        name: name.trim(),
        slug: derivedSlug,
        email: email?.trim() || null,
        phone: phone?.trim() || null,
        address: address?.trim() || null,
        theme_color: theme_color || "#0ea5e9",
        owner_name: admin_name.trim(),
        subscription_plan: "BASIC",
        status: "ACTIVE",
      },
    ])
    .select()
    .single();

  if (companyError || !company) {
    console.error("[provision-company] Company insert failed:", companyError);
    return json(
      {
        error: companyError?.message ?? "Failed to create organization.",
        code: "COMPANY_INSERT_FAILED",
      },
      400
    );
  }

  // ── Step 2: Create the auth user ─────────────────────────
  const { data: authData, error: authError } =
    await supabaseAdmin.auth.admin.createUser({
      email: admin_email.trim(),
      password: admin_password,
      email_confirm: true,
      user_metadata: {
        display_name: admin_name.trim(),
        company_id: company.id,
        role: "company_admin",
      },
    });

  if (authError || !authData?.user) {
    // ── Rollback: delete company if user creation failed ────
    console.error("[provision-company] Auth user creation failed:", authError);

    await supabaseAdmin
      .from("companies")
      .delete()
      .eq("id", company.id);

    return json(
      {
        error: authError?.message ?? "Failed to create admin user.",
        code: "AUTH_USER_FAILED",
      },
      400
    );
  }

  const userId = authData.user.id;

  // ── Step 3: Update profile (the DB trigger creates it) ───
  // The handle_new_user trigger should create the profile automatically.
  // We upsert to ensure correct role and company_id regardless.
  const { error: profileError } = await supabaseAdmin
    .from("profiles")
    .upsert(
      {
        id: userId,
        email: admin_email.trim(),
        display_name: admin_name.trim(),
        role: "company_admin",
        company_id: company.id,
      },
      { onConflict: "id" }
    );

  if (profileError) {
    // Non-fatal: profile update failed — log but don't rollback.
    // The auth user and company exist; admin can fix manually.
    console.warn(
      "[provision-company] Profile upsert failed (non-fatal):",
      profileError.message
    );
  }

  // ── Success ───────────────────────────────────────────────
  return json({
    success: true,
    company_id: company.id,
    user_id: userId,
    message: `Organization "${company.name}" and admin user provisioned successfully.`,
  });
});
