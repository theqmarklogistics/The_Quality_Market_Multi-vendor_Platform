'use client'
// Public account-deletion page. Google Play requires a web URL where users can
// delete their account and see what data is removed or kept. Signed-in users can
// delete right here; signed-out users are told how (sign in, or use the app).
import { useState } from "react";
import Link from "next/link";
import axios from "axios";
import { SignInButton, useAuth, useClerk } from "@clerk/nextjs";

export default function DeleteAccountPage() {
    const { isLoaded, isSignedIn, getToken } = useAuth();
    const { signOut } = useClerk();
    const [confirmText, setConfirmText] = useState("");
    const [status, setStatus] = useState("idle"); // idle | deleting | deleted
    const [error, setError] = useState("");

    const onDelete = async () => {
        setError("");
        setStatus("deleting");
        try {
            const token = await getToken();
            await axios.delete("/api/me", { headers: { Authorization: `Bearer ${token}` } });
            setStatus("deleted");
            await signOut({ redirectUrl: "/delete-account" }).catch(() => {});
        } catch (err) {
            setError(err?.response?.data?.error || "We couldn't delete your account. Please try again.");
            setStatus("idle");
        }
    };

    return (
        <div className="max-w-2xl mx-auto px-6 py-16 text-slate-600">
            <h1 className="text-3xl font-semibold text-slate-800 mb-2">Delete your account</h1>
            <p className="text-sm text-slate-500 mb-10">The Quality Market — web and Android app</p>

            <section className="mb-8 text-sm leading-7 space-y-2">
                <h2 className="text-lg font-semibold text-slate-700">How to delete your account</h2>
                <ul className="list-disc ml-5 space-y-1.5">
                    <li><span className="font-medium">In the app:</span> Account tab → Delete account.</li>
                    <li><span className="font-medium">On the web:</span> sign in and use the button on this page.</li>
                    <li><span className="font-medium">By email:</span> write to support@thequalitymarket.com from the address you signed up with.</li>
                </ul>
            </section>

            <section className="mb-8 text-sm leading-7 space-y-2">
                <h2 className="text-lg font-semibold text-slate-700">What gets deleted</h2>
                <ul className="list-disc ml-5 space-y-1.5">
                    <li>Your login, name, email address and profile photo.</li>
                    <li>Your cart, saved addresses, product ratings, chat memberships and notification settings.</li>
                </ul>
                <h2 className="text-lg font-semibold text-slate-700 pt-4">What we keep</h2>
                <p>
                    If you placed orders or returns, those records (items, amounts, payment and the
                    delivery address used) are kept for five years for accounting and legal reasons,
                    without your name or email attached. See our <Link href="/policy" className="text-green-600 underline">Privacy Policy</Link>.
                </p>
                <p>Store owners must contact support to close their store before deleting their account.</p>
            </section>

            <section className="rounded-lg border border-red-200 bg-red-50 p-6">
                {status === "deleted" ? (
                    <p className="text-sm text-slate-700">Your account has been deleted. Thank you for using The Quality Market.</p>
                ) : !isLoaded ? null : !isSignedIn ? (
                    <div className="space-y-3 text-sm">
                        <p>Sign in to the account you want to delete.</p>
                        <SignInButton mode="modal" forceRedirectUrl="/delete-account">
                            <button className="px-5 py-2 rounded-md bg-slate-800 text-white hover:bg-slate-900 transition">Sign in</button>
                        </SignInButton>
                    </div>
                ) : (
                    <div className="space-y-3 text-sm">
                        <p className="font-medium text-red-700">This can't be undone.</p>
                        <label htmlFor="confirm-delete" className="block">Type <span className="font-mono font-semibold">DELETE</span> to confirm</label>
                        <input
                            id="confirm-delete"
                            value={confirmText}
                            onChange={(e) => setConfirmText(e.target.value)}
                            autoComplete="off"
                            className="w-full max-w-xs border border-slate-300 rounded-md px-3 py-2 bg-white"
                        />
                        {error ? <p role="alert" className="text-red-700">{error}</p> : null}
                        <div>
                            <button
                                onClick={onDelete}
                                disabled={confirmText.trim().toUpperCase() !== "DELETE" || status === "deleting"}
                                className="px-5 py-2 rounded-md bg-red-600 text-white hover:bg-red-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {status === "deleting" ? "Deleting…" : "Permanently delete my account"}
                            </button>
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
}
