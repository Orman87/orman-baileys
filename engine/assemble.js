import { DEFAULT_CONNECTION_CONFIG } from "./config/defaults.js";
import { makeCommunitiesSocket } from "./spaces/communities.js";
import {
  makeNewsletterStatusSender,
  makeNewsletterStatusReactionSender,
  makeNewsletterStatusRevokeSender,
  makeNewsletterStatusFetcher,
  makeNewsletterStatusUpdatesFetcher,
} from "./spaces/channel-status.js";
export { Dugong } from "./studio/flows.js";
const makeWASocket = (config) => {
  const newConfig = {
    ...DEFAULT_CONNECTION_CONFIG,
    ...config,
  };
  const sock = makeCommunitiesSocket(newConfig);
  // status saluran (dari @levvsync/baileys 0.0.5, LevviSync, MIT)
  sock.sendNewsletterStatus = makeNewsletterStatusSender(sock, newConfig);
  sock.sendNewsletterStatusReaction = makeNewsletterStatusReactionSender(sock);
  sock.revokeNewsletterStatus = makeNewsletterStatusRevokeSender(sock);
  sock.getNewsletterStatuses = makeNewsletterStatusFetcher(sock);
  sock.getNewsletterStatusUpdates = makeNewsletterStatusUpdatesFetcher(sock);
  return sock;
};
export default makeWASocket;
