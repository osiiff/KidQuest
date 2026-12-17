"use server";

import { randomUUID } from "node:crypto";
import { requireTeacher } from "../guards/teacher.guards";
import { prisma } from "../prisma";
import z from "zod";
import { insertQuestionSchema, insertTasksSchema, updateQuestionSchema, updateTasksSchema } from "../validators";
import { revalidatePath } from "next/cache";
import { formatError } from "../format-error";

export async function getTeacherSubjects() {
  const teacher = await requireTeacher();

  return await prisma.subject.findMany({
    include: {
      tasks: {
        where: {
          teacherId: teacher.id,
        },
        include: {
          questions: true,
        },
      },
    },
  });
}

export async function createTeacherTask(data: z.infer<typeof insertTasksSchema>) {
    try {
        const teacher = await requireTeacher();

        const task = insertTasksSchema.parse(data);

        await prisma.task.create({
            data: {
                ...task,
                slug: `${task.slug}-${randomUUID()}`,
                teacherId: teacher.id
            },
        });

        revalidatePath('/teacher');

        return {
            success: true,
            message: 'Task created successfully'
        };

    } catch (error) {
        return {
            success: false,
            message: formatError(error)
        }
    }
}

export async function updateTeacherTask(data: z.infer<typeof updateTasksSchema> & {
    id: string
}) {
    try {
        const teacher = await requireTeacher();
        const task = updateTasksSchema.parse(data);

        const taskExists = await prisma.task.findFirst({
            where: {
                id: data.id,
                teacherId: teacher.id
            }
        });

        if(!taskExists) throw new Error('Task not found');

        await prisma.task.update({
            where: {
                id: task.id,
                teacherId: teacher.id
            },
            data: {
                title: task.title,
                description: task.description,
                image: task.image,
                difficulty: task.difficulty,
                ageGroup: task.ageGroup,
                subjectId: task.subjectId,
            },
        });

        revalidatePath('/teacher/subjects');

        return {
            success: true,
            message: 'Task updated successfully'
        }

    } catch (error) {
        return {
        success: false,
        message: formatError(error)
     }  
    }
}

export async function deleteTeacherTask(taskId: string) {
    try {
        const teacher = await requireTeacher();

        await prisma.task.delete({
            where: {
                id: taskId,
                teacherId: teacher.id
            },
        });

        revalidatePath('/teacher/subjects');

        return {
            success: true,
            message: 'Task deleted successfully'
        }

    } catch (error) {
        return {
            success: false,
            message: formatError(error)
        }
    }
}

export async function createTeacherQuestion(data: z.infer<typeof insertQuestionSchema>) {
    try {
        const teacher = await requireTeacher();

        const question = insertQuestionSchema.parse(data);

        const task = await prisma.task.findFirst({
            where: {
                id: question.taskId,
                teacherId: teacher.id
            },
        });

        if(!task) throw new Error("Task not found");

        await prisma.question.create({
            data: {
                text: question.text,
                options: question.options,
                correctAnswer: question.correctAnswer,
                taskId: task.id
            },
        });

        revalidatePath('/teacher/subjects');

        return {
            success: true,
            message: "Question created successfully"
        }

    } catch (error) {
        return {
            success: false,
            message: formatError(error)
        }
    }
}

export async function updateTeacherQuestion(
  data: z.infer<typeof updateQuestionSchema>
) {
  try {
    const teacher = await requireTeacher();

    const question = updateQuestionSchema.parse(data);

    await prisma.question.update({
      where: {
        id: question.id,
        task: {
          teacherId: teacher.id,
        },
      },
      data: {
        text: question.text,
        options: question.options,
        correctAnswer: question.correctAnswer,
      },
    });

    revalidatePath("/teacher/subjects");

    return {
      success: true,
      message: "Question updated successfully",
    };
  } catch (error) {
    return {
      success: false,
      message: formatError(error),
    };
  }
}

export async function deleteTeacherQuestion(
  questionId: string
) {
  try {
    const teacher = await requireTeacher();

    await prisma.question.delete({
      where: {
        id: questionId,
        task: {
          teacherId: teacher.id,
        },
      },
    });

    revalidatePath("/teacher/subjects");

    return {
      success: true,
      message: "Question deleted successfully",
    };
  } catch (error) {
    return {
      success: false,
      message: formatError(error),
    };
  }
}

export async function getTeacherTaskById(taskId: string) {
    const teacher = await requireTeacher();

    return await prisma.task.findFirst({
        where: {
            id: taskId,
            teacherId: teacher.id
        }
    })
}

export async function getTeacherQuestionById(questionId: string) {
    const teacher = await requireTeacher();

    return await prisma.question.findFirst({
        where: {
            id: questionId,
            task: {
                teacherId: teacher.id
            }
        }
    })
}

export async function shareTeacherTask(taskId: string) {
  try {
    const teacher = await requireTeacher();

    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        teacherId: teacher.id,
      },
    });

    if (!task) {
      throw new Error("Task not found");
    }

    if (task.shareToken) {
      return {
        success: true,
        token: task.shareToken,
      };
    }

    await prisma.task.updateMany({
      where: {
        id: taskId,
        teacherId: teacher.id,
        shareToken: null,
      },
      data: {
        shareToken: randomUUID(),
      },
    });

    const updatedTask = await prisma.task.findFirst({
      where: {
        id: taskId,
        teacherId: teacher.id,
      },
    });

    if (!updatedTask?.shareToken) {
      throw new Error("Could not share task");
    }

    revalidatePath("/teacher/subjects");

    return {
      success: true,
      token: updatedTask.shareToken,
    };
  } catch (error) {
    return {
      success: false,
      message: formatError(error),
    };
  }
}

export async function getSharedTask(token: string) {
  if (!z.uuid().safeParse(token).success) return null;
  return await prisma.task.findFirst({
    where: {
      shareToken: token,
      teacher: {
        role: "teacher",
        subscription: {
          some: {
            status: "ACTIVE",
            endDate: {
              gt: new Date(),
            },
          },
        },
      },
    },
    select: {
      id: true,
      title: true,
      description: true,
      image: true,
      difficulty: true,
      ageGroup: true,
      questions: {
        select: {
          id: true,
          text: true,
          options: true,
        },
        orderBy: {
          createdAt: "asc",
        },
      },
    },
  });
}

export async function checkSharedTaskAnswer(
  token: string,
  questionId: string,
  answer: string
) {
  try {
    z.uuid().parse(token);
    z.string().min(1).max(128).parse(questionId);
    z.string().min(1).max(10000).parse(answer);
    const question = await prisma.question.findFirst({
      where: {
        id: questionId,
        task: {
          shareToken: token,
          teacher: {
            role: "teacher",
            subscription: {
              some: {
                status: "ACTIVE",
                endDate: {
                  gt: new Date(),
                },
              },
            },
          },
        },
      },
      select: {
        correctAnswer: true,
        options: true,
      },
    });

    if (!question) {
      throw new Error("Question not available");
    }

    if (!question.options.includes(answer)) {
      throw new Error("Invalid answer");
    }

    return {
      success: true,
      isCorrect: answer === question.correctAnswer,
      correctAnswer: question.correctAnswer,
    };
  } catch (error) {
    return {
      success: false,
      message: formatError(error),
    };
  }
}

export async function disableShareLink(taskId: string) {
    try {
        const teacher = await requireTeacher();

        await prisma.task.update({
            where: {
                id: taskId,
                teacherId: teacher.id
            },
            data: {
                shareToken: null
            },
        });

        revalidatePath('/teacher/subjects');

        return {
            success: true,
            message: 'Share link disabled'
        }
    } catch (error) {
        return {
            success: false,
            message: formatError(error)
        }
    }
}



