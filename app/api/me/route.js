import { clerkClient, getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import authAdmin from "@/middlewares/authAdmin";

// DELETE /api/me — the signed-in user deletes their own account. Required by Google
// Play (in-app account deletion) and linked from the public /delete-account page.
//
// What happens:
//  • The Clerk login is deleted, so the account can no longer be signed in to.
//  • Users with no orders or return requests: the database row is deleted outright.
//    Ratings, addresses, push tokens, chat participation and rider/staff profiles
//    cascade with it.
//  • Users with orders or returns: those records must be kept for accounting
//    (see /policy §6), so the user row stays but is anonymised. Name, email and
//    photo are wiped, and data the orders don't need (cart, push tokens, chat
//    participation, saved addresses not used by an order) is deleted.
//
// Refused for store owners (the store, its products and payouts must be closed
// down by support first) and for admins (prevents locking the platform out).
export async function DELETE(request) {
    try {
        const { userId } = getAuth(request);
        if (!userId) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, role: true, store: { select: { id: true } } },
        });

        if (user?.role === "ADMIN" || (await authAdmin(userId))) {
            return NextResponse.json({
                error: "Admin accounts can't be deleted from the app. Ask another admin to remove your access first.",
            }, { status: 403 });
        }
        if (user?.store) {
            return NextResponse.json({
                error: "You own a store. Contact support@thequalitymarket.com to close your store, then delete your account.",
            }, { status: 409 });
        }

        if (user) {
            const [orderCount, returnCount] = await Promise.all([
                prisma.order.count({ where: { userId } }),
                prisma.return.count({ where: { userId } }),
            ]);

            // Riders: free their corridor and departure-schedule slots so dispatch
            // doesn't keep routing work to a deleted account.
            await prisma.$transaction([
                prisma.deliveryCorridor.updateMany({ where: { assignedRiderId: userId }, data: { assignedRiderId: null } }),
                prisma.corridorSchedule.updateMany({ where: { riderId: userId }, data: { riderId: null } }),
            ]);

            if (orderCount === 0 && returnCount === 0) {
                await prisma.user.delete({ where: { id: userId } });
            } else {
                await prisma.$transaction([
                    prisma.pushToken.deleteMany({ where: { userId } }),
                    prisma.conversationParticipant.deleteMany({ where: { userId } }),
                    // Addresses on an order are part of that order's record; others go.
                    prisma.address.deleteMany({ where: { userId, Order: { none: {} } } }),
                    prisma.user.update({
                        where: { id: userId },
                        data: {
                            name: "Deleted user",
                            email: `deleted-${userId}@deleted.invalid`,
                            image: "",
                            cart: {},
                            isActive: false,
                        },
                    }),
                ]);
            }
        }

        // Delete the login last, so a failed DB step leaves the user able to retry.
        const client = await clerkClient();
        await client.users.deleteUser(userId);

        return NextResponse.json({ message: "Your account has been deleted" });
    } catch (error) {
        console.error("Account self-deletion failed:", error);
        return NextResponse.json({
            error: "We couldn't delete your account. Please try again or contact support@thequalitymarket.com.",
        }, { status: 500 });
    }
}
