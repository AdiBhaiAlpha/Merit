// Central relationship resolver — ONE source of truth for which action a
// profile shows, used identically by Friends, RightPanel suggestions, Search
// and Profile. A profile never shows redundant buttons: exactly one primary
// action (plus Message when permitted, plus a "See options" overflow).
//
// Friendship convention in Merit: mutual follow (I follow them AND they
// follow me). Friend requests live in friendRequests/{targetId}/{fromUsername}.
export function resolveRelationship({ session, target, myFollowing = [], allFriendRequests = {} }) {
  const none = { primary: null, isFriend: false, isFollowing: false, receivedRequest: null, sentRequest: false, canMessage: false, canFollowToggle: false };
  if (!session || !target || !target.username || session.username === target.username) return none;

  const targetId = target.id || target.username;
  const myKey = session.id || session.username;
  const receivedRequest = allFriendRequests?.[myKey]?.[target.username] || null;
  const sentRequest = Boolean(allFriendRequests?.[targetId]?.[session.username]);
  const targetFollowing = Array.isArray(target.following) ? target.following : [];
  const isFollowing = myFollowing.includes(target.username);
  const isFriend = isFollowing && targetFollowing.includes(session.username);
  const mutualCount = myFollowing.filter((u) => targetFollowing.includes(u)).length;

  // Privacy gates (same defaults the Profile page has always used).
  const requestPermission = target.friendRequestPermission || 'everyone';
  const canRequest = !isFriend && !sentRequest && !receivedRequest
    && requestPermission !== 'nobody'
    && (requestPermission !== 'friends_of_friends' || mutualCount >= 1);
  const messagePermission = target.messagePermission || 'everyone';
  const canMessage = messagePermission === 'everyone'
    || (messagePermission === 'friends' && isFriend)
    || (messagePermission === 'friends_of_friends' && (isFriend || mutualCount >= 1));

  // Priority: respond to their request > cancel mine > already friends >
  // send a request > plain follow (only when a request isn't possible).
  const primary = receivedRequest ? 'confirm'
    : sentRequest ? 'cancelRequest'
    : isFriend ? 'friends'
    : canRequest ? 'addFriend'
    : 'followToggle';

  return {
    primary,
    isFriend,
    isFollowing,
    receivedRequest,
    sentRequest,
    canRequest,
    canMessage,
    // Follow/Unfollow belongs in the options menu whenever the primary
    // action is part of the friend-request family.
    canFollowToggle: primary !== 'followToggle',
  };
}
