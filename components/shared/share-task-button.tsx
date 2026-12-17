"use client";

import { disableShareLink, shareTeacherTask } from "@/lib/actions/teacher.action";
import { Link2Off, Loader2, Share2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

const ShareTaskButton = ({
    taskId,
    shareToken
}: {
    taskId: string,
    shareToken: string | null
}) => {

    const [isLoading, setIsLoading] = useState(false);

    const handleShare = async () => {
        setIsLoading(true);

        try {
            const res = await shareTeacherTask(taskId);

            if(!res.success || !res.token) {
                toast.error(res.message ?? "Could not share task");
                return;
            }

            const url = `${window.location.origin}/shared/${res.token}`;

            await navigator.clipboard.writeText(url);

            toast.success('Link copied to clipboard!');
            router.refresh();
        } catch {
            toast.error("Something went wrong")
        } finally {
            setIsLoading(false)
        }
    }

    const router = useRouter();

    const handleDisable = async () => {
        setIsLoading(true);

        try {
            const res = await disableShareLink(taskId);

            if(!res.success) {
                toast.error(res.message);
                return;
            }

            toast.success(res.message);
            router.refresh();
        } catch {
            toast.error('Something went wrong');
        } finally {
            setIsLoading(false);
        }
    }

    return (
        <>
        <button
        type="button"
        onClick={handleShare}
        disabled={isLoading}
        className="btn-secondary p-3"
        aria-label="Share task" >
            {isLoading ? (
                <Loader2 className="animate-spin" />
            ) : (
                <Share2/>
            )}
        </button>
        {shareToken && (
            <button
            type="button"
            onClick={handleDisable}
            disabled={isLoading}
            className="btn-secondary pastel-pink p-3 ml-2"
            aria-label="Disable share link"
            >
                <Link2Off/>
            </button>
        )}
        </>
    );
}
 
export default ShareTaskButton;