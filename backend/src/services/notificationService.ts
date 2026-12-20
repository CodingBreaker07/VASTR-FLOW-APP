import { Expo, type ExpoPushMessage } from 'expo-server-sdk';
import { UserModel } from '../../../database/models/User.js';
import { env } from '../config/env.js';

const expo = new Expo(env.expoAccessToken ? { accessToken: env.expoAccessToken } : undefined);

export async function sendPushToOwnersAndManagers(
  title: string,
  body: string,
  data: Record<string, unknown> = {}
): Promise<void> {
  try {
    const users = await UserModel.find({
      isActive: true,
      role: { $in: ['OWNER', 'MANAGER'] },
      expoPushTokens: { $exists: true, $ne: [] },
    })
      .select('expoPushTokens')
      .lean();

    const messages: ExpoPushMessage[] = [];
    for (const user of users) {
      for (const token of user.expoPushTokens || []) {
        if (!Expo.isExpoPushToken(token)) continue;
        messages.push({
          to: token,
          sound: 'default',
          title,
          body,
          data,
          priority: 'high',
        });
      }
    }

    if (messages.length === 0) return;

    const chunks = expo.chunkPushNotifications(messages);
    for (const chunk of chunks) {
      await expo.sendPushNotificationsAsync(chunk);
    }
  } catch (err) {
    console.error('Push notification dispatch error:', err);
  }
}

export async function notifyLowStock(sku: string, name: string, size: string, qty: number, threshold: number): Promise<void> {
  await sendPushToOwnersAndManagers(
    'Low Stock Alert',
    `${name} (${size}, ${sku}) is down to ${qty} pcs (threshold: ${threshold}).`,
    { type: 'LOW_STOCK', sku, qty }
  );
}
