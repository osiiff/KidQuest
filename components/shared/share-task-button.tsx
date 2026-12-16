"use client";

import { shareTeacherTask } from "@/lib/actions/teacher.action";
import { Loader2, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const ShareTaskButton = ({
    taskId
}: {
    taskId: string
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
        } catch {
            toast.error("Something went wrong")
        } finally {
            setIsLoading(false)
        }
    }

    return (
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
    );
}
 
export default ShareTaskButton;