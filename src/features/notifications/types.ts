export type NotificationType = "want_to_read" | "finished" | "feedback_received";

export type NotificationListItem = {
    id: string;
    type: NotificationType;
    createdAt: string;
    isRead: boolean;

    actor: {
        id: string;
        name: string;
        imageUrl: string | null;
    } | null;

    book: {
        title: string | null;
    };

    destination:
        { kind: "letter"; letterId: string } | { kind: "feedback"; feedbackId: string } | null;
};

export type NotificationPage = {
    items: NotificationListItem[];
    nextCursor: string | null;
};

export type NotificationListState =
    | { status: "unconnected" }
    | { status: "loading" }
    | { status: "error" }
    | (NotificationPage & {
          status: "success";
          moreStatus: "idle" | "loading" | "error" | "invalid";
      });
