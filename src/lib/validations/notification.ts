import { z } from "zod";

import { emptyToUndefined, paginationQuerySchema } from "./common";

export const notificationListQuerySchema = paginationQuerySchema.extend({
  unread: emptyToUndefined(z.enum(["true", "false"])),
});

export type NotificationListQuery = z.infer<typeof notificationListQuerySchema>;
