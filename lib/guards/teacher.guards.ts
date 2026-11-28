import { auth } from "@/auth";
import { prisma } from "../prisma";

export async function requireTeacher() {
    const session = await auth();
    const userId = session?.user?.id;

    if(!userId) {
        throw new Error('Unauthorized');
    }

    const user = await prisma.user.findUnique({
        where: {
            id: userId
        },
    });

    if(user?.role !== 'teacher') {
        throw new Error("Access denied")
    } 

    const subscription = await prisma.subscription.findFirst({
        where: {
            userId,
            status: 'ACTIVE',
            endDate: {
                gt: new Date(),
            },
        },
    });

    if(!subscription) throw new Error("Active subscription required");
    
    return user

}