import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createApp, OWNER_ADMIN_EMAIL } from './server';

async function jsonFetch(
  baseUrl: string,
  path: string,
  options: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> } = {}
) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.headers || {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, body: json };
}

async function runTests() {
  const app = createApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Clean Initial State (Zero seeded rooms, streams, videos)
    const initialStreams = await jsonFetch(baseUrl, '/api/live/streams');
    assert.equal(initialStreams.status, 200);
    assert.equal(initialStreams.body.streams.length, 0, 'Zero fake live streams');

    const initialRooms = await jsonFetch(baseUrl, '/api/rooms');
    assert.equal(initialRooms.status, 200);
    assert.equal(initialRooms.body.rooms.length, 0, 'Zero fake party rooms');

    const initialVideos = await jsonFetch(baseUrl, '/api/videos');
    assert.equal(initialVideos.status, 200);
    assert.equal(initialVideos.body.videos.length, 0, 'Zero fake videos');

    // Create two isolated user sessions
    const sessA = await jsonFetch(baseUrl, '/api/auth/session', {
      method: 'POST',
      body: { userId: 'user-a-001', username: 'HostAlpha', role: 'HOST', guestApproved: true },
    });
    assert.equal(sessA.status, 200);
    const tokenA = sessA.body.token as string;

    const sessB = await jsonFetch(baseUrl, '/api/auth/session', {
      method: 'POST',
      body: { userId: 'user-b-002', username: 'ViewerBeta', role: 'VIEWER', guestApproved: false },
    });
    assert.equal(sessB.status, 200);
    const tokenB = sessB.body.token as string;

    // 2. Zero Coins & Zero Stats on New Accounts
    const walletA = await jsonFetch(baseUrl, '/api/wallet', { token: tokenA });
    assert.equal(walletA.status, 200);
    assert.equal(walletA.body.coins, 0, 'New user wallet starts at 0 coins');

    const profA = await jsonFetch(baseUrl, '/api/profile', { token: tokenA });
    assert.equal(profA.status, 200);
    assert.equal(profA.body.profile.followersCount, 0);
    assert.equal(profA.body.profile.followingCount, 0);
    assert.equal(profA.body.profile.videosCount, 0);
    assert.equal(profA.body.profile.level, 0);
    assert.equal(profA.body.profile.vipLevel, 0);

    // 3. Profile Ownership, 14d Name Cooldown, 30d Username Cooldown & Uniqueness
    const crossEdit = await jsonFetch(baseUrl, '/api/profile/user-a-001', {
      method: 'PUT',
      token: tokenB,
      body: { name: 'Hijacked' },
    });
    assert.equal(crossEdit.status, 403, 'User B cannot edit User A profile');

    const nameUpdate1 = await jsonFetch(baseUrl, '/api/profile/user-a-001', {
      method: 'PUT',
      token: tokenA,
      body: { name: 'Alpha Prime', handle: '@alpha_prime' },
    });
    assert.equal(nameUpdate1.status, 200);
    assert.equal(nameUpdate1.body.profile.name, 'Alpha Prime');
    assert.equal(nameUpdate1.body.profile.handle, '@alpha_prime');

    const nameUpdateCooldown = await jsonFetch(baseUrl, '/api/profile/user-a-001', {
      method: 'PUT',
      token: tokenA,
      body: { name: 'Alpha Second' },
    });
    assert.equal(nameUpdateCooldown.status, 429, '14-day display name cooldown enforced');

    const handleUpdateCooldown = await jsonFetch(baseUrl, '/api/profile/user-a-001', {
      method: 'PUT',
      token: tokenA,
      body: { handle: '@alpha_second' },
    });
    assert.equal(handleUpdateCooldown.status, 429, '30-day username handle cooldown enforced');

    const duplicateHandle = await jsonFetch(baseUrl, '/api/profile/user-b-002', {
      method: 'PUT',
      token: tokenB,
      body: { handle: '@ALPHA_PRIME' },
    });
    assert.equal(duplicateHandle.status, 409, 'Case-insensitive handle uniqueness enforced');

    // 4. Anti-self-follow + Real Follow/Unfollow
    const selfFollow = await jsonFetch(baseUrl, '/api/follow/user-b-002', {
      method: 'POST',
      token: tokenB,
      body: { targetName: 'ViewerBeta' },
    });
    assert.equal(selfFollow.status, 400, 'Self-follow rejected');

    const followAB = await jsonFetch(baseUrl, '/api/follow/user-a-001', {
      method: 'POST',
      token: tokenB,
      body: { targetName: 'Alpha Prime' },
    });
    assert.equal(followAB.status, 200);
    assert.equal(followAB.body.targetFollowersCount, 1);

    const unfollowAB = await jsonFetch(baseUrl, '/api/follow/user-a-001', {
      method: 'DELETE',
      token: tokenB,
    });
    assert.equal(unfollowAB.status, 200);
    assert.equal(unfollowAB.body.targetFollowersCount, 0);

    // 5. Party Room Lifecycle + Ludo + Strict Roles
    const createdRoom = await jsonFetch(baseUrl, '/api/rooms', {
      method: 'POST',
      token: tokenA,
      body: {
        title: 'Royal Voice Lounge',
        roomType: 'Party Room',
        category: 'Party',
        privacy: 'Public',
        backgroundTheme: 'Galaxy',
      },
    });
    assert.equal(createdRoom.status, 201);
    const roomId = createdRoom.body.room.id as string;

    const joinRoomB = await jsonFetch(baseUrl, `/api/rooms/${roomId}/join`, {
      method: 'POST',
      token: tokenB,
    });
    assert.equal(joinRoomB.status, 200);
    assert.ok(
      joinRoomB.body.room.messages.some((m: any) => m.text === 'ViewerBeta joined this room.'),
      'Join system message recorded'
    );

    const joinRoomBDup = await jsonFetch(baseUrl, `/api/rooms/${roomId}/join`, {
      method: 'POST',
      token: tokenB,
    });
    assert.equal(joinRoomBDup.status, 200);
    const joinCount = joinRoomBDup.body.room.messages.filter(
      (m: any) => m.text === 'ViewerBeta joined this room.'
    ).length;
    assert.equal(joinCount, 1, 'Join notice deduplicated');

    const viewerBgBlocked = await jsonFetch(baseUrl, `/api/rooms/${roomId}/control`, {
      method: 'POST',
      token: tokenB,
      body: { action: 'update_background', backgroundTheme: 'Neon' },
    });
    assert.equal(viewerBgBlocked.status, 403, 'Viewer blocked from changing room background');

    const viewerEndBlocked = await jsonFetch(baseUrl, `/api/rooms/${roomId}/end`, {
      method: 'POST',
      token: tokenB,
    });
    assert.equal(viewerEndBlocked.status, 403, 'Non-host blocked from ending room');

    // Ludo match start/roll/move
    const ludoStart = await jsonFetch(baseUrl, `/api/rooms/${roomId}/control`, {
      method: 'POST',
      token: tokenA,
      body: { action: 'ludo_action', command: 'start' },
    });
    assert.equal(ludoStart.status, 200);
    assert.equal(ludoStart.body.room.ludoState.status, 'playing');

    const ludoRoll = await jsonFetch(baseUrl, `/api/rooms/${roomId}/control`, {
      method: 'POST',
      token: tokenA,
      body: { action: 'ludo_action', command: 'roll' },
    });
    assert.equal(ludoRoll.status, 200);
    assert.ok(ludoRoll.body.room.ludoState.diceValue >= 1 && ludoRoll.body.room.ludoState.diceValue <= 6);

    const leaveRoomB = await jsonFetch(baseUrl, `/api/rooms/${roomId}/leave`, {
      method: 'POST',
      token: tokenB,
    });
    assert.equal(leaveRoomB.status, 200);
    assert.equal(leaveRoomB.body.status, 'active', 'Viewer leaving keeps room active');

    const hostEndRoom = await jsonFetch(baseUrl, `/api/rooms/${roomId}/end`, {
      method: 'POST',
      token: tokenA,
    });
    assert.equal(hostEndRoom.status, 200);
    assert.equal(hostEndRoom.body.room.status, 'closed');

    const activeRoomsAfterEnd = await jsonFetch(baseUrl, '/api/rooms');
    assert.equal(activeRoomsAfterEnd.body.rooms.length, 0, 'Ended room removed from list');

    // 6. Video Live Lifecycle + Strict Roles
    const createdLive = await jsonFetch(baseUrl, '/api/live/streams', {
      method: 'POST',
      token: tokenA,
      body: { title: 'Evening Showcase', category: 'Popular' },
    });
    assert.equal(createdLive.status, 201);
    const streamId = createdLive.body.stream.id as string;

    const joinLiveB = await jsonFetch(baseUrl, `/api/live/streams/${streamId}/join`, {
      method: 'POST',
      token: tokenB,
    });
    assert.equal(joinLiveB.status, 200);

    const viewerCamBlocked = await jsonFetch(baseUrl, `/api/live/streams/${streamId}/action`, {
      method: 'POST',
      token: tokenB,
      body: { action: 'toggle_camera' },
    });
    assert.equal(viewerCamBlocked.status, 403, 'Viewer blocked from host camera');

    const reqGuest = await jsonFetch(baseUrl, `/api/live/streams/${streamId}/action`, {
      method: 'POST',
      token: tokenB,
      body: { action: 'request_guest' },
    });
    assert.equal(reqGuest.status, 200);

    const acceptGuest = await jsonFetch(baseUrl, `/api/live/streams/${streamId}/action`, {
      method: 'POST',
      token: tokenA,
      body: { action: 'accept_guest', targetUserId: 'user-b-002', targetUsername: 'ViewerBeta' },
    });
    assert.equal(acceptGuest.status, 200);
    assert.equal(acceptGuest.body.stream.approvedGuests.length, 1);

    const viewerEndLiveBlocked = await jsonFetch(baseUrl, `/api/live/streams/${streamId}/end`, {
      method: 'POST',
      token: tokenB,
    });
    assert.equal(viewerEndLiveBlocked.status, 403, 'Viewer blocked from ending broadcast');

    const leaveLiveB = await jsonFetch(baseUrl, `/api/live/streams/${streamId}/leave`, {
      method: 'POST',
      token: tokenB,
    });
    assert.equal(leaveLiveB.status, 200);

    const hostEndLive = await jsonFetch(baseUrl, `/api/live/streams/${streamId}/end`, {
      method: 'POST',
      token: tokenA,
    });
    assert.equal(hostEndLive.status, 200);
    assert.equal(hostEndLive.body.stream.isLive, false);

    const liveAfterEnd = await jsonFetch(baseUrl, '/api/live/streams');
    assert.equal(liveAfterEnd.body.streams.length, 0, 'Ended broadcast removed from list');

    // 7. Inbox DM + Reply + Edit/Delete Ownership + Real Voice Upload/Playback
    const threadRes = await jsonFetch(baseUrl, '/api/inbox/threads', {
      method: 'POST',
      token: tokenA,
      body: { targetUserId: 'user-b-002', targetName: 'ViewerBeta' },
    });
    assert.equal(threadRes.status, 201);
    const threadId = threadRes.body.thread.id as string;

    const msgRes = await jsonFetch(baseUrl, `/api/inbox/${threadId}/messages`, {
      method: 'POST',
      token: tokenA,
      body: { text: 'Hello ViewerBeta!', kind: 'text' },
    });
    assert.equal(msgRes.status, 201);
    const msgId = msgRes.body.message.id as string;

    const nonSenderEdit = await jsonFetch(baseUrl, `/api/inbox/${threadId}/messages/${msgId}`, {
      method: 'PUT',
      token: tokenB,
      body: { text: 'Tampered' },
    });
    assert.equal(nonSenderEdit.status, 403, 'Non-sender cannot edit message');

    const senderEdit = await jsonFetch(baseUrl, `/api/inbox/${threadId}/messages/${msgId}`, {
      method: 'PUT',
      token: tokenA,
      body: { text: 'Hello ViewerBeta (edited)!' },
    });
    assert.equal(senderEdit.status, 200);
    assert.equal(senderEdit.body.message.edited, true);

    const nonSenderDelete = await jsonFetch(baseUrl, `/api/inbox/${threadId}/messages/${msgId}`, {
      method: 'DELETE',
      token: tokenB,
    });
    assert.equal(nonSenderDelete.status, 403, 'Non-sender cannot delete message');

    const senderDelete = await jsonFetch(baseUrl, `/api/inbox/${threadId}/messages/${msgId}`, {
      method: 'DELETE',
      token: tokenA,
    });
    assert.equal(senderDelete.status, 200);
    assert.equal(senderDelete.body.message.deleted, true);

    const voiceUpload = await jsonFetch(baseUrl, '/api/inbox/voice', {
      method: 'POST',
      token: tokenA,
      body: {
        audioBase64: Buffer.from('WEBM_AUDIO_BYTES').toString('base64'),
        mimeType: 'audio/webm',
        durationSec: 4,
      },
    });
    assert.equal(voiceUpload.status, 201);
    const voiceMedia = await fetch(`${baseUrl}${voiceUpload.body.mediaUrl}`);
    assert.equal(voiceMedia.status, 200, 'Uploaded voice note is playable');

    // 8. Agora Token Endpoint Security & Missing Env Check
    const unauthAgora = await jsonFetch(baseUrl, '/api/agora/token', {
      method: 'POST',
      body: { channelName: 'room_123456', channelType: 'room' },
    });
    assert.equal(unauthAgora.status, 401);

    const viewerPubAgora = await jsonFetch(baseUrl, '/api/agora/token', {
      method: 'POST',
      token: tokenB,
      body: { channelName: 'room_123456', channelType: 'room', requestedRole: 'publisher' },
    });
    assert.equal(viewerPubAgora.status, 403, 'Viewer denied publisher RTC token');

    const hostAgora = await jsonFetch(baseUrl, '/api/agora/token', {
      method: 'POST',
      token: tokenA,
      body: { channelName: 'room_123456', channelType: 'room', requestedRole: 'publisher' },
    });
    assert.equal(hostAgora.status, 503, 'Structured 503 returned when AGORA env keys are unconfigured');

    // 9. Videos Upload & Like
    const postVid = await jsonFetch(baseUrl, '/api/videos', {
      method: 'POST',
      token: tokenA,
      body: { caption: 'First real clip', hashtags: '#Sunoparty', poster: 'https://example.com/p.png' },
    });
    assert.equal(postVid.status, 201);
    const vidId = postVid.body.video.id as string;

    const likeVid = await jsonFetch(baseUrl, `/api/videos/${vidId}/like`, {
      method: 'POST',
      token: tokenB,
    });
    assert.equal(likeVid.status, 200);
    assert.equal(likeVid.body.likes, 1);

    // 10. Live Camera On/Off, Mic Toggle & Front/Rear Flip Controls
    const live2 = await jsonFetch(baseUrl, '/api/live/streams', {
      method: 'POST',
      token: tokenA,
      body: { title: 'Camera Control Stream', category: 'Popular' },
    });
    assert.equal(live2.status, 201);
    const live2Id = live2.body.stream.id as string;
    assert.equal(live2.body.stream.hostCamOn, true);
    assert.equal(live2.body.stream.hostMicOn, true);
    assert.equal(live2.body.stream.cameraFacing, 'user');

    const camOff = await jsonFetch(baseUrl, `/api/live/streams/${live2Id}/action`, {
      method: 'POST',
      token: tokenA,
      body: { action: 'toggle_camera', enabled: false },
    });
    assert.equal(camOff.status, 200);
    assert.equal(camOff.body.stream.hostCamOn, false);

    const camOn = await jsonFetch(baseUrl, `/api/live/streams/${live2Id}/action`, {
      method: 'POST',
      token: tokenA,
      body: { action: 'toggle_camera', enabled: true },
    });
    assert.equal(camOn.status, 200);
    assert.equal(camOn.body.stream.hostCamOn, true);

    const micOff = await jsonFetch(baseUrl, `/api/live/streams/${live2Id}/action`, {
      method: 'POST',
      token: tokenA,
      body: { action: 'toggle_mic', enabled: false },
    });
    assert.equal(micOff.status, 200);
    assert.equal(micOff.body.stream.hostMicOn, false);

    const flipRear = await jsonFetch(baseUrl, `/api/live/streams/${live2Id}/action`, {
      method: 'POST',
      token: tokenA,
      body: { action: 'flip_camera', facing: 'environment' },
    });
    assert.equal(flipRear.status, 200);
    assert.equal(flipRear.body.stream.cameraFacing, 'environment');

    const flipFront = await jsonFetch(baseUrl, `/api/live/streams/${live2Id}/action`, {
      method: 'POST',
      token: tokenA,
      body: { action: 'flip_camera', facing: 'user' },
    });
    assert.equal(flipFront.status, 200);
    assert.equal(flipFront.body.stream.cameraFacing, 'user');

    const viewerFlipBlocked = await jsonFetch(baseUrl, `/api/live/streams/${live2Id}/action`, {
      method: 'POST',
      token: tokenB,
      body: { action: 'flip_camera', facing: 'environment' },
    });
    assert.equal(viewerFlipBlocked.status, 403, 'Viewer blocked from flipping host camera');

    // Guest approved flow for camera, mic & flip
    const sessGuest = await jsonFetch(baseUrl, '/api/auth/session', {
      method: 'POST',
      body: { userId: 'guest-g-003', username: 'GuestGamma', role: 'GUEST', guestApproved: false },
    });
    assert.equal(sessGuest.status, 200);
    const tokenGuest = sessGuest.body.token as string;

    const unapprovedGuestFlip = await jsonFetch(baseUrl, `/api/live/streams/${live2Id}/action`, {
      method: 'POST',
      token: tokenGuest,
      body: { action: 'guest_flip_camera' },
    });
    assert.equal(unapprovedGuestFlip.status, 403, 'Unapproved guest cannot flip camera');

    const approveGuest = await jsonFetch(baseUrl, `/api/live/streams/${live2Id}/action`, {
      method: 'POST',
      token: tokenA,
      body: { action: 'accept_guest', targetUserId: 'guest-g-003', targetUsername: 'GuestGamma' },
    });
    assert.equal(approveGuest.status, 200);

    const guestCamToggle = await jsonFetch(baseUrl, `/api/live/streams/${live2Id}/action`, {
      method: 'POST',
      token: tokenGuest,
      body: { action: 'guest_camera' },
    });
    assert.equal(guestCamToggle.status, 200);
    assert.equal(
      guestCamToggle.body.stream.approvedGuests.find((g: any) => g.userId === 'guest-g-003').camOn,
      false
    );

    const guestFlipAllowed = await jsonFetch(baseUrl, `/api/live/streams/${live2Id}/action`, {
      method: 'POST',
      token: tokenGuest,
      body: { action: 'guest_flip_camera' },
    });
    assert.equal(guestFlipAllowed.status, 200);

    await jsonFetch(baseUrl, `/api/live/streams/${live2Id}/end`, { method: 'POST', token: tokenA });

    // 11. Coin-Based Games & Exclusive 5,000,000 Test Account Balance
    const appWithAuth = createApp({
      verifyFirebaseToken: async (idToken: string) => {
        if (idToken === 'hdr.test-dev.sig') {
          return {
            uid: 'uid-test-dev',
            email: 'appdeveloper2211@gmail.com',
            name: 'App Developer',
          };
        }
        if (idToken === 'hdr.normal-user.sig') {
          return {
            uid: 'uid-normal-user',
            email: 'normaluser@example.com',
            name: 'Normal Player',
          };
        }
        throw new Error('Invalid token');
      },
    });
    const authServer = http.createServer(appWithAuth);
    await new Promise<void>((resolve) => authServer.listen(0, '127.0.0.1', resolve));
    const authBaseUrl = `http://127.0.0.1:${(authServer.address() as AddressInfo).port}`;

    try {
      // Normal account starts at 0 coins and cannot bet without coins
      const normalSess = await jsonFetch(authBaseUrl, '/api/auth/session', {
        method: 'POST',
        body: { firebaseIdToken: 'hdr.normal-user.sig', role: 'VIEWER' },
      });
      assert.equal(normalSess.status, 200);
      assert.equal(normalSess.body.coins, 0, 'Normal account starts with 0 coins');
      assert.equal(normalSess.body.isTestAccount, false);

      const noBalancePlay = await jsonFetch(authBaseUrl, '/api/games/play', {
        method: 'POST',
        token: normalSess.body.token,
        body: { gameId: 'dice', bet: 50, choice: 'high' },
      });
      assert.equal(noBalancePlay.status, 400, 'Betting with 0 coins fails cleanly');

      // Normal account tops up coins and plays all 3 coin-based games
      const topupNormal = await jsonFetch(authBaseUrl, '/api/wallet/topup', {
        method: 'POST',
        token: normalSess.body.token,
        body: { coins: 500, title: 'Starter Package' },
      });
      assert.equal(topupNormal.status, 200);
      assert.equal(topupNormal.body.coins, 500);

      let expectedNormalCoins = 500;
      for (const payload of [
        { gameId: 'dice', bet: 50, choice: 'high' },
        { gameId: 'wheel', bet: 50 },
        { gameId: 'treasure', bet: 50, pickedIndex: 1 },
      ]) {
        const playRes = await jsonFetch(authBaseUrl, '/api/games/play', {
          method: 'POST',
          token: normalSess.body.token,
          body: payload,
        });
        assert.equal(playRes.status, 200);
        expectedNormalCoins = expectedNormalCoins - 50 + playRes.body.round.payout;
        assert.equal(playRes.body.coins, expectedNormalCoins, 'Game payout math updates coins accurately');
      }

      const normalHistory = await jsonFetch(authBaseUrl, '/api/games/history', {
        token: normalSess.body.token,
      });
      assert.equal(normalHistory.status, 200);
      assert.equal(normalHistory.body.rounds.length, 3, 'All 3 game rounds saved to user history');

      // Test developer account ONLY receives 5,000,000 coins
      const testDevSess = await jsonFetch(authBaseUrl, '/api/auth/session', {
        method: 'POST',
        body: { firebaseIdToken: 'hdr.test-dev.sig', role: 'VIEWER' },
      });
      assert.equal(testDevSess.status, 200);
      assert.equal(testDevSess.body.coins, 5_000_000, 'Test account receives 5,000,000 coins');
      assert.equal(testDevSess.body.isTestAccount, true);

      const testDevWallet = await jsonFetch(authBaseUrl, '/api/wallet', {
        token: testDevSess.body.token,
      });
      assert.equal(testDevWallet.status, 200);
      assert.equal(testDevWallet.body.coins, 5_000_000);
      assert.equal(testDevWallet.body.isTestAccount, true);

      const testDevPlay = await jsonFetch(authBaseUrl, '/api/games/play', {
        method: 'POST',
        token: testDevSess.body.token,
        body: { gameId: 'wheel', bet: 1000 },
      });
      assert.equal(testDevPlay.status, 200);
      assert.equal(testDevPlay.body.coins, 5_000_000 - 1000 + testDevPlay.body.round.payout);

      // Re-checking normal user wallet confirms strict account isolation
      const normalWalletCheck = await jsonFetch(authBaseUrl, '/api/wallet', {
        token: normalSess.body.token,
      });
      assert.equal(normalWalletCheck.status, 200);
      assert.equal(normalWalletCheck.body.coins, expectedNormalCoins);
      assert.notEqual(normalWalletCheck.body.coins, 5_000_000);

      // 12. Firebase UID Profile Edit, Media Upload, Persistence on Reload & Sync to Rooms
      const devMediaUpload = await jsonFetch(authBaseUrl, '/api/profile/media', {
        method: 'POST',
        token: testDevSess.body.token,
        body: {
          kind: 'avatar',
          imageBase64: Buffer.from('FAKE_PNG_IMAGE_BYTES').toString('base64'),
          mimeType: 'image/png',
        },
      });
      assert.equal(devMediaUpload.status, 201);
      assert.ok(devMediaUpload.body.url.startsWith('/api/media/profile/'));

      const uploadedImgRes = await fetch(`${authBaseUrl}${devMediaUpload.body.url}`);
      assert.equal(uploadedImgRes.status, 200, 'Uploaded avatar image is served persistently');

      const devProfileUpdate = await jsonFetch(authBaseUrl, '/api/profile/uid-test-dev', {
        method: 'PUT',
        token: testDevSess.body.token,
        body: {
          bio: 'Updated Firebase Creator Bio',
          city: 'Dubai',
          countryCode: 'AE',
          avatar: devMediaUpload.body.url,
          coverId: 'black-golden-luxury',
          customCoverUrl: '',
        },
      });
      assert.equal(devProfileUpdate.status, 200);
      assert.equal(devProfileUpdate.body.profile.bio, 'Updated Firebase Creator Bio');
      assert.equal(devProfileUpdate.body.profile.city, 'Dubai');
      assert.equal(devProfileUpdate.body.profile.avatar, devMediaUpload.body.url);

      // Simulate page reload -> new session with same Firebase UID must NOT overwrite edited bio/avatar
      const devReloadSess = await jsonFetch(authBaseUrl, '/api/auth/session', {
        method: 'POST',
        body: { firebaseIdToken: 'hdr.test-dev.sig', role: 'VIEWER' },
      });
      assert.equal(devReloadSess.status, 200);
      assert.equal(devReloadSess.body.profile.bio, 'Updated Firebase Creator Bio');
      assert.equal(devReloadSess.body.profile.city, 'Dubai');
      assert.equal(devReloadSess.body.profile.avatar, devMediaUpload.body.url);
      assert.equal(devReloadSess.body.coins, testDevPlay.body.coins, 'Test account coins preserved after reload');
    } finally {
      await new Promise<void>((resolve) => authServer.close(() => resolve()));
    }

    // 13. Party Room Audio Permission Promotion, Mute Sync & Seat Demotion
    const audioRoomCreate = await jsonFetch(baseUrl, '/api/rooms', {
      method: 'POST',
      token: tokenA,
      body: { title: 'Audio Seat Verification Room', roomType: 'Party Room', category: 'Party' },
    });
    assert.equal(audioRoomCreate.status, 201);
    const audioRoomId = audioRoomCreate.body.room.id as string;
    const audioChannel = audioRoomCreate.body.room.channelName as string;

    await jsonFetch(baseUrl, `/api/rooms/${audioRoomId}/join`, {
      method: 'POST',
      token: tokenB,
    });

    // Viewer initially blocked from publisher RTC token
    const viewerAudioTokenBlocked = await jsonFetch(baseUrl, '/api/agora/token', {
      method: 'POST',
      token: tokenB,
      body: { channelName: audioChannel, channelType: 'room', resourceId: audioRoomId, requestedRole: 'publisher' },
    });
    assert.equal(viewerAudioTokenBlocked.status, 403, 'Viewer cannot publish room audio before taking a seat');

    // Viewer requests seat -> Host accepts -> Viewer promoted to participant -> publisher auth passes (503 unconfigured, not 403)
    const reqSeat = await jsonFetch(baseUrl, `/api/rooms/${audioRoomId}/control`, {
      method: 'POST',
      token: tokenB,
      body: { action: 'request_seat', seatNumber: 2 },
    });
    assert.equal(reqSeat.status, 200);

    const acceptSeat = await jsonFetch(baseUrl, `/api/rooms/${audioRoomId}/control`, {
      method: 'POST',
      token: tokenA,
      body: { action: 'accept_seat', targetUserId: 'user-b-002', seatNumber: 2 },
    });
    assert.equal(acceptSeat.status, 200);
    assert.equal(acceptSeat.body.room.seats[1].occupantId, 'user-b-002');
    assert.equal(acceptSeat.body.room.seats[1].muted, false);

    const seatedAudioToken = await jsonFetch(baseUrl, '/api/agora/token', {
      method: 'POST',
      token: tokenB,
      body: { channelName: audioChannel, channelType: 'room', resourceId: audioRoomId, requestedRole: 'publisher' },
    });
    assert.equal(seatedAudioToken.status, 503, 'Seated participant authorized for publisher token (only missing AGORA env)');

    // Host mutes seated participant -> muted state propagates
    const hostMute = await jsonFetch(baseUrl, `/api/rooms/${audioRoomId}/control`, {
      method: 'POST',
      token: tokenA,
      body: { action: 'mute_participant', targetUserId: 'user-b-002', muted: true },
    });
    assert.equal(hostMute.status, 200);
    assert.equal(hostMute.body.room.seats[1].muted, true);

    // Speaker unmutes self -> muted becomes false
    const selfUnmute = await jsonFetch(baseUrl, `/api/rooms/${audioRoomId}/control`, {
      method: 'POST',
      token: tokenB,
      body: { action: 'own_mic', muted: false },
    });
    assert.equal(selfUnmute.status, 200);
    assert.equal(selfUnmute.body.room.seats[1].muted, false);

    // Host removes speaker from seat -> speaker demoted back to viewer & publisher token blocked
    const removeSeat = await jsonFetch(baseUrl, `/api/rooms/${audioRoomId}/control`, {
      method: 'POST',
      token: tokenA,
      body: { action: 'remove_from_seat', targetUserId: 'user-b-002' },
    });
    assert.equal(removeSeat.status, 200);
    assert.equal(removeSeat.body.room.seats[1].occupantId, undefined);

    const demotedToken = await jsonFetch(baseUrl, '/api/agora/token', {
      method: 'POST',
      token: tokenB,
      body: { channelName: audioChannel, channelType: 'room', resourceId: audioRoomId, requestedRole: 'publisher' },
    });
    assert.equal(demotedToken.status, 403, 'Removed speaker loses publisher permission');
    await jsonFetch(baseUrl, `/api/rooms/${audioRoomId}/end`, { method: 'POST', token: tokenA });

    // 14. Dedicated Dev/Test Sandbox Isolation Verification
    const sandboxList = await jsonFetch(baseUrl, '/api/dev/sandbox');
    assert.equal(sandboxList.status, 200);
    assert.equal(sandboxList.body.accounts.length, 4, 'Four isolated sandbox test IDs registered');

    const spoofSandbox = await jsonFetch(baseUrl, '/api/auth/session', {
      method: 'POST',
      body: { userId: 'test_host_01', role: 'HOST' },
    });
    assert.equal(spoofSandbox.status, 403, 'Spoofing reserved sandbox ID via normal session is rejected');

    const realUsersList = await jsonFetch(baseUrl, '/api/users', { token: tokenA });
    assert.equal(realUsersList.status, 200);
    assert.ok(
      !realUsersList.body.users.some((u: any) => u.id === 'test_host_01'),
      'Sandbox test IDs excluded from real user search by default'
    );

    const sbSeed = await jsonFetch(baseUrl, '/api/dev/sandbox/seed', { method: 'POST' });
    assert.equal(sbSeed.status, 200);
    assert.equal(sbSeed.body.room.id, 'room_sandbox_party');
    assert.equal(sbSeed.body.stream.id, 'live_sandbox_01');

    const sbHostSess = await jsonFetch(baseUrl, '/api/auth/session', {
      method: 'POST',
      body: { sandboxTestId: 'test_host_01', role: 'HOST' },
    });
    assert.equal(sbHostSess.status, 200);
    assert.equal(sbHostSess.body.isTestSandbox, true);
    assert.equal(sbHostSess.body.userId, 'test_host_01');

    // 15. Security Headers & Negative Input Validation Verification
    const healthRes = await jsonFetch(baseUrl, '/api/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.ok(healthRes.headers.get('permissions-policy')?.includes('camera=(self)'));

    const negTopup = await jsonFetch(baseUrl, '/api/wallet/topup', {
      method: 'POST',
      token: tokenA,
      body: { coins: -500 },
    });
    assert.equal(negTopup.status, 400, 'Negative wallet top-up rejected');

    const badGameBetLow = await jsonFetch(baseUrl, '/api/games/play', {
      method: 'POST',
      token: tokenA,
      body: { gameId: 'dice', bet: 5, choice: 'high' },
    });
    assert.equal(badGameBetLow.status, 400, 'Sub-minimum game bet rejected');

    const badGameBetHigh = await jsonFetch(baseUrl, '/api/games/play', {
      method: 'POST',
      token: tokenA,
      body: { gameId: 'dice', bet: 999999, choice: 'high' },
    });
    assert.equal(badGameBetHigh.status, 400, 'Over-limit game bet rejected');

    const invalidGift = await jsonFetch(baseUrl, '/api/gifts/send', {
      method: 'POST',
      token: tokenA,
      body: { giftId: 'nonexistent-gift', qty: 1 },
    });
    assert.equal(invalidGift.status, 404, 'Unknown gift ID rejected');

    // 16. Cross-Instance Firestore Hydration & Ended/Closed Resurrection Guard
    const hydStreamId = 'live_firestore_hyd_01';
    const hydStreamJoin = await jsonFetch(baseUrl, `/api/live/streams/${hydStreamId}/join`, {
      method: 'POST',
      token: tokenB,
      body: {
        hydrate: {
          hostId: 'user-a-001',
          hostName: 'Alpha Prime',
          title: 'Cross-Device Live',
          category: 'Popular',
          channelName: hydStreamId,
        },
      },
    });
    assert.equal(hydStreamJoin.status, 200, 'Live stream hydrates cleanly from Firestore metadata');
    assert.equal(hydStreamJoin.body.stream.id, hydStreamId);
    assert.equal(hydStreamJoin.body.stream.hostId, 'user-a-001');

    const endHydStream = await jsonFetch(baseUrl, `/api/live/streams/${hydStreamId}/end`, {
      method: 'POST',
      token: tokenA,
    });
    assert.equal(endHydStream.status, 200);

    const resurrectStream = await jsonFetch(baseUrl, `/api/live/streams/${hydStreamId}/join`, {
      method: 'POST',
      token: tokenB,
      body: {
        hydrate: {
          hostId: 'user-a-001',
          hostName: 'Alpha Prime',
          title: 'Cross-Device Live',
        },
      },
    });
    assert.equal(resurrectStream.status, 404, 'Ended stream cannot be resurrected via hydrate');

    const hydRoomId = 'room_firestore_hyd_01';
    const hydRoomJoin = await jsonFetch(baseUrl, `/api/rooms/${hydRoomId}/join`, {
      method: 'POST',
      token: tokenB,
      body: {
        hydrate: {
          hostId: 'user-a-001',
          hostName: 'Alpha Prime',
          roomCode: '778899',
          title: 'Cross-Device Party',
          category: 'Party',
        },
      },
    });
    assert.equal(hydRoomJoin.status, 200, 'Party room hydrates cleanly from Firestore metadata');
    assert.equal(hydRoomJoin.body.room.id, hydRoomId);

    // 17. Host Seat #1 Preservation on Leave & Room Gift Broadcast
    const hostLeaveHydRoom = await jsonFetch(baseUrl, `/api/rooms/${hydRoomId}/leave`, {
      method: 'POST',
      token: tokenA,
    });
    assert.equal(hostLeaveHydRoom.status, 200);
    assert.equal(hostLeaveHydRoom.body.status, 'active');

    const fetchedHydRoom = await jsonFetch(baseUrl, `/api/rooms/${hydRoomId}`, {
      token: tokenB,
    });
    assert.equal(fetchedHydRoom.status, 200);
    assert.equal(
      fetchedHydRoom.body.room.seats[0].occupantId,
      'user-a-001',
      'Host remains seated in Seat #1 even on transient leave beacon'
    );
    assert.ok(
      fetchedHydRoom.body.room.members.some((m: any) => m.id === 'user-a-001'),
      'Host remains in room members list'
    );

    const roomGiftBroadcast = await jsonFetch(baseUrl, `/api/rooms/${hydRoomId}/control`, {
      method: 'POST',
      token: tokenB,
      body: { action: 'gift', giftId: 'g-rose' },
    });
    assert.equal(roomGiftBroadcast.status, 200);
    assert.ok(
      roomGiftBroadcast.body.room.messages.some((m: any) => m.type === 'gift' && m.text.includes('Rose')),
      'Room gift control broadcasts gift message to room feed'
    );

    const closeHydRoom = await jsonFetch(baseUrl, `/api/rooms/${hydRoomId}/end`, {
      method: 'POST',
      token: tokenA,
    });
    assert.equal(closeHydRoom.status, 200);

    const resurrectRoom = await jsonFetch(baseUrl, `/api/rooms/${hydRoomId}/join`, {
      method: 'POST',
      token: tokenB,
      body: {
        hydrate: {
          hostId: 'user-a-001',
          title: 'Cross-Device Party',
        },
      },
    });
    assert.equal(resurrectRoom.status, 404, 'Closed room cannot be resurrected via hydrate');

    // 18. Disk-Backed Persistence & Media Reload Across Restart
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vidmate-persist-'));
    const storeFile = path.join(tmpDir, 'store.json');
    try {
      const appPersist1 = createApp({ persistencePath: storeFile });
      const srvPersist1 = http.createServer(appPersist1);
      await new Promise<void>((resolve) => srvPersist1.listen(0, '127.0.0.1', resolve));
      const basePersist1 = `http://127.0.0.1:${(srvPersist1.address() as AddressInfo).port}`;

      let savedMediaUrl = '';
      try {
        const pSess = await jsonFetch(basePersist1, '/api/auth/session', {
          method: 'POST',
          body: { userId: 'persist-user-1', username: 'PersistHost', role: 'HOST' },
        });
        assert.equal(pSess.status, 200);

        const pMedia = await jsonFetch(basePersist1, '/api/profile/media', {
          method: 'POST',
          token: pSess.body.token,
          body: {
            kind: 'avatar',
            imageBase64: Buffer.from('PERSISTENT_AVATAR_BYTES').toString('base64'),
            mimeType: 'image/png',
          },
        });
        assert.equal(pMedia.status, 201);
        savedMediaUrl = pMedia.body.url;

        const pRoom = await jsonFetch(basePersist1, '/api/rooms', {
          method: 'POST',
          token: pSess.body.token,
          body: { title: 'Restart Surviving Room', roomType: 'Party Room', category: 'Party' },
        });
        assert.equal(pRoom.status, 201);
      } finally {
        await new Promise<void>((resolve) => srvPersist1.close(() => resolve()));
      }

      // Boot second server instance pointing at the same store.json
      const appPersist2 = createApp({ persistencePath: storeFile });
      const srvPersist2 = http.createServer(appPersist2);
      await new Promise<void>((resolve) => srvPersist2.listen(0, '127.0.0.1', resolve));
      const basePersist2 = `http://127.0.0.1:${(srvPersist2.address() as AddressInfo).port}`;

      try {
        const roomsAfterRestart = await jsonFetch(basePersist2, '/api/rooms');
        assert.equal(roomsAfterRestart.status, 200);
        assert.ok(
          roomsAfterRestart.body.rooms.some((r: any) => r.title === 'Restart Surviving Room'),
          'Active room persisted to disk across server restart'
        );

        const mediaAfterRestart = await fetch(`${basePersist2}${savedMediaUrl}`);
        assert.equal(mediaAfterRestart.status, 200, 'Uploaded profile media persisted on disk across restart');
      } finally {
        await new Promise<void>((resolve) => srvPersist2.close(() => resolve()));
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    // 19. Agora RTC Real Token Signing Verification (Publisher & Subscriber)
    const prevAgoraAppId = process.env.AGORA_APP_ID;
    const prevAgoraCert = process.env.AGORA_APP_CERTIFICATE;
    process.env.AGORA_APP_ID = '0123456789abcdef0123456789abcdef';
    process.env.AGORA_APP_CERTIFICATE = 'fedcba9876543210fedcba9876543210';
    try {
      const liveTokenRoom = await jsonFetch(baseUrl, '/api/live/streams', {
        method: 'POST',
        token: tokenA,
        body: { title: 'Agora Token Test Live', category: 'Popular' },
      });
      assert.equal(liveTokenRoom.status, 201);
      const tokenLiveId = liveTokenRoom.body.stream.id as string;
      const tokenLiveChannel = liveTokenRoom.body.stream.channelName as string;

      const hostLiveToken = await jsonFetch(baseUrl, '/api/agora/token', {
        method: 'POST',
        token: tokenA,
        body: {
          channelName: tokenLiveChannel,
          channelType: 'live',
          resourceId: tokenLiveId,
          requestedRole: 'publisher',
        },
      });
      assert.equal(hostLiveToken.status, 200, 'Host obtains signed Agora publisher RTC token');
      assert.equal(hostLiveToken.body.role, 'publisher');
      assert.equal(hostLiveToken.body.channelName, tokenLiveChannel);
      assert.equal(hostLiveToken.body.appId, process.env.AGORA_APP_ID);
      assert.ok(typeof hostLiveToken.body.token === 'string' && hostLiveToken.body.token.length > 20);
      assert.ok(typeof hostLiveToken.body.uid === 'number' && hostLiveToken.body.uid > 0);

      const viewerSubToken = await jsonFetch(baseUrl, '/api/agora/token', {
        method: 'POST',
        token: tokenB,
        body: {
          channelName: tokenLiveChannel,
          channelType: 'live',
          resourceId: tokenLiveId,
          requestedRole: 'subscriber',
        },
      });
      assert.equal(viewerSubToken.status, 200, 'Viewer obtains signed Agora subscriber RTC token');
      assert.equal(viewerSubToken.body.role, 'subscriber');
      assert.ok(typeof viewerSubToken.body.token === 'string' && viewerSubToken.body.token.length > 20);

      await jsonFetch(baseUrl, `/api/live/streams/${tokenLiveId}/end`, { method: 'POST', token: tokenA });
    } finally {
      if (prevAgoraAppId === undefined) delete process.env.AGORA_APP_ID;
      else process.env.AGORA_APP_ID = prevAgoraAppId;
      if (prevAgoraCert === undefined) delete process.env.AGORA_APP_CERTIFICATE;
      else process.env.AGORA_APP_CERTIFICATE = prevAgoraCert;
    }

    // 20. Instant Live/Room Card Removal (endedIds/closedIds, hostEnd beacon, single active room)
    const quickLive = await jsonFetch(baseUrl, '/api/live/streams', {
      method: 'POST',
      token: tokenA,
      body: { title: 'Beacon Unload Live', category: 'Popular' },
    });
    assert.equal(quickLive.status, 201);
    const quickLiveId = quickLive.body.stream.id as string;

    const beaconEndLive = await jsonFetch(baseUrl, `/api/live/streams/${quickLiveId}/leave`, {
      method: 'POST',
      token: tokenA,
      body: { hostEnd: true },
    });
    assert.equal(beaconEndLive.status, 200);
    assert.equal(beaconEndLive.body.isLive, false);

    const liveMetaAfterUnload = await jsonFetch(baseUrl, '/api/live/streams');
    assert.equal(liveMetaAfterUnload.status, 200);
    assert.ok(
      !liveMetaAfterUnload.body.streams.some((s: any) => s.id === quickLiveId),
      'Unloaded live card disappears immediately'
    );
    assert.ok(
      Array.isArray(liveMetaAfterUnload.body.endedIds) &&
        liveMetaAfterUnload.body.endedIds.includes(quickLiveId),
      'GET /api/live/streams exposes endedIds to suppress stale Firestore echoes'
    );

    const roomOne = await jsonFetch(baseUrl, '/api/rooms', {
      method: 'POST',
      token: tokenA,
      body: { title: 'Room One', roomType: 'Party Room', category: 'Party' },
    });
    assert.equal(roomOne.status, 201);
    const roomOneId = roomOne.body.room.id as string;

    const roomTwo = await jsonFetch(baseUrl, '/api/rooms', {
      method: 'POST',
      token: tokenA,
      body: { title: 'Room Two', roomType: 'Party Room', category: 'Party' },
    });
    assert.equal(roomTwo.status, 201);
    const roomTwoId = roomTwo.body.room.id as string;

    const beaconEndRoom = await jsonFetch(baseUrl, `/api/rooms/${roomTwoId}/leave`, {
      method: 'POST',
      token: tokenA,
      body: { hostEnd: true },
    });
    assert.equal(beaconEndRoom.status, 200);
    assert.equal(beaconEndRoom.body.status, 'closed');

    const roomsMetaAfter = await jsonFetch(baseUrl, '/api/rooms');
    assert.equal(roomsMetaAfter.status, 200);
    assert.ok(
      !roomsMetaAfter.body.rooms.some((r: any) => r.id === roomOneId || r.id === roomTwoId),
      'Both old and unloaded rooms are gone immediately'
    );
    assert.ok(roomsMetaAfter.body.closedIds.includes(roomOneId), 'Previous host room added to closedIds');
    assert.ok(roomsMetaAfter.body.closedIds.includes(roomTwoId), 'Unloaded host room added to closedIds');

    // 21. Production CORS Verification for Vercel Frontend & AI Studio Preview Origins
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const vercelPreflight = await fetch(`${baseUrl}/api/live/streams`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://vidmate-mauve.vercel.app',
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Content-Type,Authorization',
        },
      });
      assert.equal(vercelPreflight.status, 204);
      assert.equal(
        vercelPreflight.headers.get('access-control-allow-origin'),
        'https://vidmate-mauve.vercel.app',
        'Production CORS allows Vercel frontend origin'
      );
      assert.ok(
        vercelPreflight.headers.get('access-control-allow-headers')?.includes('Authorization'),
        'Production CORS preflight allows Authorization header'
      );

      const vercelSessionPreflight = await fetch(`${baseUrl}/api/auth/session`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://vidmate-mauve.vercel.app',
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Content-Type',
        },
      });
      assert.equal(vercelSessionPreflight.status, 204);
      assert.equal(
        vercelSessionPreflight.headers.get('access-control-allow-origin'),
        'https://vidmate-mauve.vercel.app'
      );

      const sunopartyPreflight = await fetch(`${baseUrl}/api/live/streams`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://sunoparty-appdeveloper2211-del.vercel.app',
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Content-Type,Authorization',
        },
      });
      assert.equal(sunopartyPreflight.status, 204);
      assert.equal(
        sunopartyPreflight.headers.get('access-control-allow-origin'),
        'https://sunoparty-appdeveloper2211-del.vercel.app',
        'Production CORS allows official Sunoparty Vercel frontend origin'
      );
      assert.ok(
        sunopartyPreflight.headers.get('access-control-allow-headers')?.includes('Authorization'),
        'Production CORS preflight allows Authorization header for Sunoparty origin'
      );

      const sunopartySessionPreflight = await fetch(`${baseUrl}/api/auth/session`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://sunoparty-appdeveloper2211-del.vercel.app',
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Content-Type,Authorization',
        },
      });
      assert.equal(sunopartySessionPreflight.status, 204);
      assert.equal(
        sunopartySessionPreflight.headers.get('access-control-allow-origin'),
        'https://sunoparty-appdeveloper2211-del.vercel.app'
      );

      const spoofedSunopartyPreflight = await fetch(`${baseUrl}/api/live/streams`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://sunoparty-evil.vercel.app',
          'Access-Control-Request-Method': 'POST',
        },
      });
      assert.equal(spoofedSunopartyPreflight.status, 204);
      assert.equal(
        spoofedSunopartyPreflight.headers.get('access-control-allow-origin'),
        null,
        'Production CORS blocks spoofed sunoparty-*.vercel.app subdomains'
      );

      const untrustedPreflight = await fetch(`${baseUrl}/api/live/streams`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://evil.example.com',
          'Access-Control-Request-Method': 'POST',
        },
      });
      assert.equal(untrustedPreflight.status, 204);
      assert.equal(
        untrustedPreflight.headers.get('access-control-allow-origin'),
        null,
        'Production CORS blocks untrusted third-party origins'
      );
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
    }

    // 22. Super Admin Security, Sections A-J, 10-Theme Lock, Reports & Idempotency
    const adminApp = createApp({
      verifyFirebaseToken: async (idToken: string) => {
        if (idToken === 'fb-owner-verified') {
          return {
            uid: 'owner-uid-001',
            email: 'appdeveloper2211@gmail.com',
            emailVerified: true,
            name: 'Sunoparty Owner',
          };
        }
        if (idToken === 'fb-owner-unverified') {
          return {
            uid: 'owner-unverified-001',
            email: 'appdeveloper2211@gmail.com',
            emailVerified: false,
            name: 'Unverified Owner',
          };
        }
        if (idToken === 'fb-regular-user') {
          return {
            uid: 'regular-uid-002',
            email: 'creator@example.com',
            emailVerified: true,
            name: 'Creator User',
          };
        }
        throw new Error('Invalid test Firebase ID token');
      },
    });
    const adminServer = http.createServer(adminApp);
    await new Promise<void>((resolve) => adminServer.listen(0, '127.0.0.1', resolve));
    const adminBase = `http://127.0.0.1:${(adminServer.address() as AddressInfo).port}`;

    try {
      // Unauthenticated checks
      const unauthStatus = await jsonFetch(adminBase, '/api/auth/admin-status');
      assert.equal(unauthStatus.status, 401, 'Unauthenticated admin-status rejected');
      const unauthDash = await jsonFetch(adminBase, '/api/admin/dashboard');
      assert.equal(unauthDash.status, 401, 'Unauthenticated admin dashboard rejected');

      // Sandbox session check
      const sbSess = await jsonFetch(adminBase, '/api/auth/session', {
        method: 'POST',
        body: { sandboxTestId: 'test_host_01', role: 'HOST' },
      });
      assert.equal(sbSess.status, 200);
      assert.equal(sbSess.body.isAdmin, false);
      const sbDash = await jsonFetch(adminBase, '/api/admin/dashboard', { token: sbSess.body.token });
      assert.equal(sbDash.status, 403, 'Sandbox account blocked from admin APIs');

      // Regular verified Firebase user check
      const regSess = await jsonFetch(adminBase, '/api/auth/session', {
        method: 'POST',
        body: { firebaseIdToken: 'fb-regular-user', role: 'VIEWER' },
      });
      assert.equal(regSess.status, 200);
      assert.equal(regSess.body.isAdmin, false);
      const regToken = regSess.body.token as string;
      const regAdminStatus = await jsonFetch(adminBase, '/api/auth/admin-status', { token: regToken });
      assert.equal(regAdminStatus.status, 200);
      assert.equal(regAdminStatus.body.isAdmin, false);
      const regDash = await jsonFetch(adminBase, '/api/admin/dashboard', { token: regToken });
      assert.equal(regDash.status, 403, 'Non-owner Firebase user blocked from admin APIs');

      // Unverified owner email check
      const unverifiedOwnerSess = await jsonFetch(adminBase, '/api/auth/session', {
        method: 'POST',
        body: { firebaseIdToken: 'fb-owner-unverified', role: 'VIEWER' },
      });
      assert.equal(unverifiedOwnerSess.status, 200);
      assert.equal(unverifiedOwnerSess.body.isAdmin, false, 'Unverified owner cannot access admin');
      const unverifiedDash = await jsonFetch(adminBase, '/api/admin/dashboard', {
        token: unverifiedOwnerSess.body.token,
      });
      assert.equal(unverifiedDash.status, 403, 'Unverified owner email blocked from admin APIs');

      // Verified Super Admin Owner check
      const ownerSess = await jsonFetch(adminBase, '/api/auth/session', {
        method: 'POST',
        body: { firebaseIdToken: 'fb-owner-verified', role: 'HOST' },
      });
      assert.equal(ownerSess.status, 200);
      assert.equal(ownerSess.body.isAdmin, true);
      const ownerToken = ownerSess.body.token as string;

      const ownerAdminStatus = await jsonFetch(adminBase, '/api/auth/admin-status', { token: ownerToken });
      assert.equal(ownerAdminStatus.status, 200);
      assert.equal(ownerAdminStatus.body.isAdmin, true);
      assert.equal(ownerAdminStatus.body.emailVerified, true);

      // A. Dashboard & B. Users
      const dash = await jsonFetch(adminBase, '/api/admin/dashboard', { token: ownerToken });
      assert.equal(dash.status, 200);
      assert.ok(dash.body.metrics.totalUsers >= 2);

      const usersList = await jsonFetch(adminBase, '/api/admin/users?q=creator', { token: ownerToken });
      assert.equal(usersList.status, 200);
      assert.ok(usersList.body.users.some((u: any) => u.id === 'regular-uid-002'));

      const editRegUser = await jsonFetch(adminBase, '/api/admin/users/regular-uid-002', {
        method: 'PUT',
        token: ownerToken,
        body: { name: 'Creator Verified', verified: true, adminNotes: 'Checked by Super Admin' },
      });
      assert.equal(editRegUser.status, 200);
      assert.equal(editRegUser.body.user.verified, true);

      // Owner cannot self-ban
      const selfBan = await jsonFetch(adminBase, '/api/admin/users/owner-uid-001/status', {
        method: 'POST',
        token: ownerToken,
        body: { status: 'banned', reason: 'Self test' },
      });
      assert.equal(selfBan.status, 400, 'Primary Super Admin cannot ban self');

      // C. Wallet Add/Deduct + Negative Guard + Idempotency-Key
      const idempKey = 'adm-test-idemp-100';
      const addCoins1 = await jsonFetch(adminBase, '/api/admin/wallet/adjust', {
        method: 'POST',
        token: ownerToken,
        headers: { 'Idempotency-Key': idempKey },
        body: { userId: 'regular-uid-002', mode: 'add', amount: 500, reason: 'Creator prize' },
      });
      assert.equal(addCoins1.status, 200);
      assert.equal(addCoins1.body.coins, 500);

      const addCoinsDup = await jsonFetch(adminBase, '/api/admin/wallet/adjust', {
        method: 'POST',
        token: ownerToken,
        headers: { 'Idempotency-Key': idempKey },
        body: { userId: 'regular-uid-002', mode: 'add', amount: 500, reason: 'Creator prize' },
      });
      assert.equal(addCoinsDup.status, 200);
      assert.equal(addCoinsDup.body.coins, 500, 'Idempotency-Key prevents duplicate coin credit');

      const overDeduct = await jsonFetch(adminBase, '/api/admin/wallet/adjust', {
        method: 'POST',
        token: ownerToken,
        body: { userId: 'regular-uid-002', mode: 'deduct', amount: 900, reason: 'Over-deduct test' },
      });
      assert.equal(overDeduct.status, 400, 'Negative balance deduction rejected');

      const validDeduct = await jsonFetch(adminBase, '/api/admin/wallet/adjust', {
        method: 'POST',
        token: ownerToken,
        body: { userId: 'regular-uid-002', mode: 'deduct', amount: 150, reason: 'Fee test' },
      });
      assert.equal(validDeduct.status, 200);
      assert.equal(validDeduct.body.coins, 350);

      // D. VIP & Levels
      const vipUpdate = await jsonFetch(adminBase, '/api/admin/users/regular-uid-002/vip-level', {
        method: 'POST',
        token: ownerToken,
        body: { vipLevel: 6, level: 42, equippedFrame: 'golden-crown', entryEffect: 'Royal Phoenix' },
      });
      assert.equal(vipUpdate.status, 200);
      assert.equal(vipUpdate.body.user.vipLevel, 6);
      assert.equal(vipUpdate.body.user.level, 42);
      assert.ok(vipUpdate.body.user.vipHistory.length >= 1);

      // E. Gifts CRUD
      const newGift = await jsonFetch(adminBase, '/api/admin/gifts', {
        method: 'POST',
        token: ownerToken,
        body: { name: 'Royal Falcon', price: 888, art: 'crown', category: 'Gifts' },
      });
      assert.equal(newGift.status, 201);
      const createdGiftId = newGift.body.gift.id as string;

      const updGift = await jsonFetch(adminBase, `/api/admin/gifts/${createdGiftId}`, {
        method: 'PUT',
        token: ownerToken,
        body: { price: 999 },
      });
      assert.equal(updGift.status, 200);
      assert.equal(updGift.body.gift.price, 999);

      const pubCatalog = await jsonFetch(adminBase, '/api/settings/public');
      assert.equal(pubCatalog.status, 200);
      assert.ok(pubCatalog.body.gifts.some((g: any) => g.id === createdGiftId && g.price === 999));

      const delGift = await jsonFetch(adminBase, `/api/admin/gifts/${createdGiftId}`, {
        method: 'DELETE',
        token: ownerToken,
      });
      assert.equal(delGift.status, 200);

      // F. Live & Party Room Force End
      const regHostSess = await jsonFetch(adminBase, '/api/auth/session', {
        method: 'POST',
        body: { firebaseIdToken: 'fb-regular-user', role: 'HOST' },
      });
      assert.equal(regHostSess.status, 200);
      assert.equal(regHostSess.body.isAdmin, false, 'Regular HOST user is still not admin');
      const regHostToken = regHostSess.body.token as string;

      const regLive = await jsonFetch(adminBase, '/api/live/streams', {
        method: 'POST',
        token: regHostToken,
        body: { title: 'Admin Moderated Stream', category: 'Popular' },
      });
      assert.equal(regLive.status, 201);
      const regLiveId = regLive.body.stream.id as string;

      const forceEndLive = await jsonFetch(adminBase, `/api/admin/live/${regLiveId}/end`, {
        method: 'POST',
        token: ownerToken,
      });
      assert.equal(forceEndLive.status, 200);
      assert.equal(forceEndLive.body.stream.isLive, false);

      const regRoom = await jsonFetch(adminBase, '/api/rooms', {
        method: 'POST',
        token: regHostToken,
        body: { title: 'Admin Moderated Room', roomType: 'Party Room', category: 'Party' },
      });
      assert.equal(regRoom.status, 201);
      const regRoomId = regRoom.body.room.id as string;

      const forceEndRoom = await jsonFetch(adminBase, `/api/admin/rooms/${regRoomId}/end`, {
        method: 'POST',
        token: ownerToken,
      });
      assert.equal(forceEndRoom.status, 200);
      assert.equal(forceEndRoom.body.room.status, 'closed');

      // G. Store Catalog CRUD
      const newStoreItem = await jsonFetch(adminBase, '/api/admin/store', {
        method: 'POST',
        token: ownerToken,
        body: { type: 'coin_package', name: 'Holiday Pack', coins: 2500, priceLabel: '$3.99' },
      });
      assert.equal(newStoreItem.status, 201);
      const storeItemId = newStoreItem.body.item.id as string;

      const delStoreItem = await jsonFetch(adminBase, `/api/admin/store/${storeItemId}`, {
        method: 'DELETE',
        token: ownerToken,
      });
      assert.equal(delStoreItem.status, 200);

      // H. Notifications Broadcast
      const broadcastRes = await jsonFetch(adminBase, '/api/admin/notifications/send', {
        method: 'POST',
        token: ownerToken,
        body: { targetMode: 'all', title: 'Platform Notice', message: 'Welcome to upgraded Sunoparty!' },
      });
      assert.equal(broadcastRes.status, 201);
      assert.ok(broadcastRes.body.broadcast.sentCount >= 2);

      const regNotifs = await jsonFetch(adminBase, '/api/notifications', { token: regToken });
      assert.equal(regNotifs.status, 200);
      assert.ok(regNotifs.body.notifications.some((n: any) => n.actor === 'Platform Notice'));

      // I. User Report Submission & Admin Resolution
      const repCreate = await jsonFetch(adminBase, '/api/reports', {
        method: 'POST',
        token: regToken,
        body: { targetType: 'room', targetId: regRoomId, reason: 'Inappropriate room title' },
      });
      assert.equal(repCreate.status, 201);
      const repId = repCreate.body.report.id as string;

      const repResolve = await jsonFetch(adminBase, `/api/admin/reports/${repId}/resolve`, {
        method: 'POST',
        token: ownerToken,
        body: { status: 'reviewed', resolutionNote: 'Room closed by moderator' },
      });
      assert.equal(repResolve.status, 200);
      assert.equal(repResolve.body.report.status, 'reviewed');

      // J. Global Theme Settings & Personal Theme Lock + Account Hold/Ban Enforcement
      const lockTheme = await jsonFetch(adminBase, '/api/admin/settings', {
        method: 'PUT',
        token: ownerToken,
        body: { globalTheme: 'emerald-green', allowPersonalThemes: false },
      });
      assert.equal(lockTheme.status, 200);
      assert.equal(lockTheme.body.settings.globalTheme, 'emerald-green');

      const lockedUserTheme = await jsonFetch(adminBase, '/api/profile/theme', {
        method: 'PUT',
        token: regToken,
        body: { theme: 'cyber-cyan' },
      });
      assert.equal(lockedUserTheme.status, 403, 'Locked personal themes reject user override');

      await jsonFetch(adminBase, '/api/admin/settings', {
        method: 'PUT',
        token: ownerToken,
        body: { allowPersonalThemes: true },
      });
      const unlockedUserTheme = await jsonFetch(adminBase, '/api/profile/theme', {
        method: 'PUT',
        token: regToken,
        body: { theme: 'cyber-cyan' },
      });
      assert.equal(unlockedUserTheme.status, 200);
      assert.equal(unlockedUserTheme.body.personalTheme, 'cyber-cyan');

      // Wallet hold blocks spend/gifts, ban invalidates session
      const holdUser = await jsonFetch(adminBase, '/api/admin/users/regular-uid-002/status', {
        method: 'POST',
        token: ownerToken,
        body: { status: 'held', reason: 'Payment review' },
      });
      assert.equal(holdUser.status, 200);

      const heldSpend = await jsonFetch(adminBase, '/api/wallet/spend', {
        method: 'POST',
        token: regToken,
        body: { amount: 10, title: 'VIP frame' },
      });
      assert.equal(heldSpend.status, 403, 'Wallet hold blocks financial spends');

      const banUser = await jsonFetch(adminBase, '/api/admin/users/regular-uid-002/status', {
        method: 'POST',
        token: ownerToken,
        body: { status: 'banned', reason: 'Policy violation' },
      });
      assert.equal(banUser.status, 200);

      const bannedRetry = await jsonFetch(adminBase, '/api/wallet', { token: regToken });
      assert.equal(bannedRetry.status, 401, 'Banned user session invalidated immediately');

      // Audit logs captured both denied & allowed events
      const auditRes = await jsonFetch(adminBase, '/api/admin/audit', { token: ownerToken });
      assert.equal(auditRes.status, 200);
      assert.ok(auditRes.body.adminEntries.some((e: any) => e.allowed === false));
      assert.ok(auditRes.body.adminEntries.some((e: any) => e.action === 'admin:settings_update'));
    } finally {
      await new Promise<void>((resolve) => adminServer.close(() => resolve()));
    }

    // 23. JSON 404 Fallback, Live Guest Invite/Mute/Flip/Isolation, and Separate CP & GenC Modules
    const programApp = createApp({
      persistencePath: null,
      verifyFirebaseToken: async (idToken: string) => {
        if (idToken === 'fb-owner') {
          return { uid: 'prog-owner', email: OWNER_ADMIN_EMAIL, emailVerified: true, name: 'Super Admin' };
        }
        if (idToken === 'fb-cp-user') {
          return { uid: 'prog-cp-user', email: 'cpuser@example.com', emailVerified: true, name: 'CP User' };
        }
        if (idToken === 'fb-genc-user') {
          return { uid: 'prog-genc-user', email: 'gencuser@example.com', emailVerified: true, name: 'GenC User' };
        }
        if (idToken === 'fb-viewer-guest') {
          return { uid: 'prog-guest-user', email: 'guest@example.com', emailVerified: true, name: 'Guest User' };
        }
        throw new Error('Invalid token');
      },
    });
    const programServer = await new Promise<http.Server>((resolve) => {
      const s = programApp.listen(0, () => resolve(s));
    });
    try {
      const pAddr = programServer.address() as AddressInfo;
      const pBase = `http://127.0.0.1:${pAddr.port}`;

      // 23a. Unknown /api/* route returns clean JSON 404 (not HTML)
      const unknownApi = await jsonFetch(pBase, '/api/does-not-exist-check');
      assert.equal(unknownApi.status, 404);
      assert.equal(unknownApi.body.error, 'API route not found');

      // Sessions
      const ownerS = await jsonFetch(pBase, '/api/auth/session', {
        method: 'POST',
        body: { firebaseIdToken: 'fb-owner', role: 'HOST' },
      });
      const cpS = await jsonFetch(pBase, '/api/auth/session', {
        method: 'POST',
        body: { firebaseIdToken: 'fb-cp-user', role: 'VIEWER' },
      });
      const gencS = await jsonFetch(pBase, '/api/auth/session', {
        method: 'POST',
        body: { firebaseIdToken: 'fb-genc-user', role: 'VIEWER' },
      });
      const guestS = await jsonFetch(pBase, '/api/auth/session', {
        method: 'POST',
        body: { firebaseIdToken: 'fb-viewer-guest', role: 'VIEWER' },
      });
      const ownerT = ownerS.body.token as string;
      const cpT = cpS.body.token as string;
      const gencT = gencS.body.token as string;
      const guestT = guestS.body.token as string;

      // 23b. Live Guest Full Lifecycle + Cross-Stream Isolation + Like
      const hostStream1 = await jsonFetch(pBase, '/api/live/streams', {
        method: 'POST',
        token: ownerT,
        body: { title: 'Stage One Live', category: 'Popular' },
      });
      assert.equal(hostStream1.status, 201);
      const s1Id = hostStream1.body.stream.id as string;
      const s1Chan = hostStream1.body.stream.channelName as string;

      await jsonFetch(pBase, `/api/live/streams/${s1Id}/join`, { method: 'POST', token: guestT });

      // Like action increments likes
      const likeRes = await jsonFetch(pBase, `/api/live/streams/${s1Id}/action`, {
        method: 'POST',
        token: guestT,
        body: { action: 'like', count: 3 },
      });
      assert.equal(likeRes.status, 200);
      assert.equal(likeRes.body.stream.likes, 3);

      // Request -> Cancel guest request
      await jsonFetch(pBase, `/api/live/streams/${s1Id}/action`, {
        method: 'POST',
        token: guestT,
        body: { action: 'request_guest' },
      });
      const cancelledReq = await jsonFetch(pBase, `/api/live/streams/${s1Id}/action`, {
        method: 'POST',
        token: guestT,
        body: { action: 'cancel_guest_request' },
      });
      assert.equal(cancelledReq.status, 200);
      assert.equal(cancelledReq.body.stream.guestRequests.length, 0);

      // Invite -> Reject
      const inv1 = await jsonFetch(pBase, `/api/live/streams/${s1Id}/action`, {
        method: 'POST',
        token: ownerT,
        body: { action: 'invite_guest', targetUserId: 'prog-guest-user', targetUsername: 'Guest User' },
      });
      assert.equal(inv1.status, 200);
      assert.equal(inv1.body.stream.guestInvites.length, 1);

      const rejInv = await jsonFetch(pBase, `/api/live/streams/${s1Id}/action`, {
        method: 'POST',
        token: guestT,
        body: { action: 'reject_guest_invite' },
      });
      assert.equal(rejInv.status, 200);
      assert.equal(rejInv.body.stream.guestInvites.length, 0);

      // Invite -> Accept -> Upgrade to GUEST -> Host mute -> Flip camera -> Remove
      await jsonFetch(pBase, `/api/live/streams/${s1Id}/action`, {
        method: 'POST',
        token: ownerT,
        body: { action: 'invite_guest', targetUserId: 'prog-guest-user', targetUsername: 'Guest User' },
      });
      const accInv = await jsonFetch(pBase, `/api/live/streams/${s1Id}/action`, {
        method: 'POST',
        token: guestT,
        body: { action: 'accept_guest_invite' },
      });
      assert.equal(accInv.status, 200);
      assert.equal(accInv.body.stream.approvedGuests.length, 1);

      const guestRoleS = await jsonFetch(pBase, '/api/auth/session', {
        method: 'POST',
        body: { firebaseIdToken: 'fb-viewer-guest', role: 'GUEST', guestApproved: true },
      });
      const guestRoleT = guestRoleS.body.token as string;

      // Cross-stream isolation: guest CANNOT publish into a DIFFERENT stream even with guestApproved:true
      const hostStream2 = await jsonFetch(pBase, '/api/live/streams', {
        method: 'POST',
        token: ownerT,
        body: { title: 'Stage Two Live', category: 'Popular' },
      });
      const s2Id = hostStream2.body.stream.id as string;
      const crossStreamTok = await jsonFetch(pBase, '/api/agora/token', {
        method: 'POST',
        token: guestRoleT,
        body: { channelName: hostStream2.body.stream.channelName, channelType: 'live', resourceId: s2Id, requestedRole: 'publisher' },
      });
      assert.equal(crossStreamTok.status, 403, 'Stale guestApproved must NOT grant publisher token on another stream');

      // Re-invite on s2, accept, host mute, flip camera, remove
      await jsonFetch(pBase, `/api/live/streams/${s2Id}/action`, {
        method: 'POST',
        token: ownerT,
        body: { action: 'invite_guest', targetUserId: 'prog-guest-user', targetUsername: 'Guest User' },
      });
      await jsonFetch(pBase, `/api/live/streams/${s2Id}/action`, {
        method: 'POST',
        token: guestRoleT,
        body: { action: 'accept_guest_invite' },
      });
      const muteRes = await jsonFetch(pBase, `/api/live/streams/${s2Id}/action`, {
        method: 'POST',
        token: ownerT,
        body: { action: 'host_mute_guest', targetUserId: 'prog-guest-user', muted: true },
      });
      assert.equal(muteRes.status, 200);
      assert.equal(muteRes.body.stream.approvedGuests[0].muted, true);

      const flipRes = await jsonFetch(pBase, `/api/live/streams/${s2Id}/action`, {
        method: 'POST',
        token: guestRoleT,
        body: { action: 'guest_flip_camera', facing: 'environment' },
      });
      assert.equal(flipRes.status, 200);
      assert.equal(flipRes.body.stream.approvedGuests[0].facing, 'environment');

      const rmRes = await jsonFetch(pBase, `/api/live/streams/${s2Id}/action`, {
        method: 'POST',
        token: ownerT,
        body: { action: 'remove_guest', targetUserId: 'prog-guest-user' },
      });
      assert.equal(rmRes.status, 200);
      assert.equal(rmRes.body.stream.approvedGuests.length, 0);

      // 23c. Separate CP Module RBAC + Approval + Commission Ledger + Cross-Role Separation
      const cpApply = await jsonFetch(pBase, '/api/cp/apply', {
        method: 'POST',
        token: cpT,
        body: { name: 'Alpha CP Partner', email: 'cpuser@example.com', note: 'Applying for CP' },
      });
      assert.equal(cpApply.status, 201);
      const cpAppId = cpApply.body.application.id as string;

      const cpSelfApprove = await jsonFetch(pBase, `/api/admin/cp/applications/${cpAppId}/review`, {
        method: 'POST',
        token: cpT,
        body: { decision: 'approve' },
      });
      assert.equal(cpSelfApprove.status, 403, 'Non-admin cannot approve CP application');

      const cpAdminApprove = await jsonFetch(pBase, `/api/admin/cp/applications/${cpAppId}/review`, {
        method: 'POST',
        token: ownerT,
        body: { decision: 'approve' },
      });
      assert.equal(cpAdminApprove.status, 200);
      const cpId = cpAdminApprove.body.profile.id as string;

      const cpDash = await jsonFetch(pBase, '/api/cp/dashboard', { token: cpT });
      assert.equal(cpDash.status, 200);
      assert.equal(cpDash.body.scope, 'own');

      const cpDeniedGenC = await jsonFetch(pBase, '/api/genc/dashboard', { token: cpT });
      assert.equal(cpDeniedGenC.status, 403, 'Active CP user must NOT access GenC dashboard');

      const cpLedger = await jsonFetch(pBase, '/api/admin/cp/commissions', {
        method: 'POST',
        token: ownerT,
        body: { cpId, amount: 250, currency: 'USD', status: 'pending_confirmation', note: 'Manual entry' },
      });
      assert.equal(cpLedger.status, 201);
      assert.equal(cpLedger.body.profile.totalRecordedAmount, 250);

      const cpSuspend = await jsonFetch(pBase, `/api/admin/cp/profiles/${cpId}/status`, {
        method: 'POST',
        token: ownerT,
        body: { status: 'suspended', reason: 'Audit check' },
      });
      assert.equal(cpSuspend.status, 200);
      const cpDashBlocked = await jsonFetch(pBase, '/api/cp/dashboard', { token: cpT });
      assert.equal(cpDashBlocked.status, 403, 'Suspended CP blocked from dashboard');
      await jsonFetch(pBase, `/api/admin/cp/profiles/${cpId}/status`, {
        method: 'POST',
        token: ownerT,
        body: { status: 'active', reason: 'Reactivated' },
      });

      const cpAudit = await jsonFetch(pBase, '/api/admin/cp/audit', { token: ownerT });
      assert.equal(cpAudit.status, 200);
      assert.ok(cpAudit.body.entries.some((e: any) => e.action === 'admin:cp_commission_record'));

      // 23d. Separate GenC Module RBAC + Agency Listing Privacy + Cross-Role Separation
      const gencApply = await jsonFetch(pBase, '/api/genc/apply', {
        method: 'POST',
        token: gencT,
        body: { name: 'Beta GenC Lead', email: 'gencuser@example.com', region: 'Middle East', note: 'Managing live agencies' },
      });
      assert.equal(gencApply.status, 201);
      const gencAppId = gencApply.body.application.id as string;

      const gencApprove = await jsonFetch(pBase, `/api/admin/genc/applications/${gencAppId}/review`, {
        method: 'POST',
        token: ownerT,
        body: { decision: 'approve' },
      });
      assert.equal(gencApprove.status, 200);

      const gencDeniedCp = await jsonFetch(pBase, '/api/cp/dashboard', { token: gencT });
      assert.equal(gencDeniedCp.status, 403, 'Active GenC user must NOT access CP dashboard');

      const agencyCreate = await jsonFetch(pBase, '/api/genc/agencies', {
        method: 'POST',
        token: gencT,
        body: {
          name: 'Sunoparty Royal Agency',
          region: 'Middle East',
          representativeName: 'Private Rep',
          representativeContact: '+971-50-000-0000',
          hostsCount: 18,
          memberCount: 120,
          activeRoomsCount: 4,
          performanceScore: 95,
        },
      });
      assert.equal(agencyCreate.status, 201);
      const agId = agencyCreate.body.agency.id as string;

      // Public directory hides private representative contact
      const pubDir = await jsonFetch(pBase, '/api/genc/agencies');
      assert.equal(pubDir.status, 200);
      assert.equal(pubDir.body.agencies.length, 1);
      assert.equal(pubDir.body.agencies[0].representativeContact, undefined, 'Public directory must hide private rep contact');

      // Assigned GenC & Admin DO see private representative contact
      const privDir = await jsonFetch(pBase, '/api/genc/agencies', { token: gencT });
      assert.equal(privDir.body.agencies[0].representativeContact, '+971-50-000-0000');

      // Unauthorized user cannot edit agency
      const unauthEdit = await jsonFetch(pBase, `/api/genc/agencies/${agId}`, {
        method: 'PUT',
        token: cpT,
        body: { name: 'Hacked Agency' },
      });
      assert.equal(unauthEdit.status, 403);

      // Disable & reactivate agency
      const disAg = await jsonFetch(pBase, `/api/genc/agencies/${agId}/status`, {
        method: 'POST',
        token: gencT,
        body: { status: 'disabled', reason: 'Maintenance' },
      });
      assert.equal(disAg.status, 200);
      assert.equal(disAg.body.agency.status, 'disabled');

      const pubAfterDisable = await jsonFetch(pBase, '/api/genc/agencies');
      assert.equal(pubAfterDisable.body.agencies.length, 0, 'Disabled agency hidden from public directory');

      const rolesCheck = await jsonFetch(pBase, '/api/auth/roles', { token: cpT });
      assert.equal(rolesCheck.status, 200);
      assert.equal(rolesCheck.body.cp.status, 'active');
      assert.equal(rolesCheck.body.genc, null);

      const gencAudit = await jsonFetch(pBase, '/api/admin/genc/audit', { token: ownerT });
      assert.equal(gencAudit.status, 200);
      assert.ok(gencAudit.body.entries.some((e: any) => e.action === 'genc:agency_create'));
      assert.ok(s1Chan.startsWith('live_'));
    } finally {
      await new Promise<void>((resolve) => programServer.close(() => resolve()));
    }

    // 24. Super Admin Pagination, UID Search, adminUid, createIfMissing & Durable Idempotency Across Restart
    const adminTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vm-admin-idemp-'));
    const adminPersistFile = path.join(adminTmpDir, 'state.json');
    const makeVerifier = () => async (idToken: string) => {
      if (idToken === 'fb-owner-p') {
        return { uid: 'owner-uid-p', email: OWNER_ADMIN_EMAIL, emailVerified: true, name: 'Super Admin' };
      }
      if (idToken === 'fb-u1-p') {
        return { uid: 'persist-user-01', email: 'u1@example.com', emailVerified: true, name: 'Alpha User' };
      }
      if (idToken === 'fb-u2-p') {
        return { uid: 'persist-user-02', email: 'u2@example.com', emailVerified: true, name: 'Beta User' };
      }
      throw new Error('Invalid token');
    };
    try {
      const app1 = createApp({ persistencePath: adminPersistFile, verifyFirebaseToken: makeVerifier() });
      const srv1 = await new Promise<http.Server>((resolve) => {
        const s = app1.listen(0, '127.0.0.1', () => resolve(s));
      });
      const base1 = `http://127.0.0.1:${(srv1.address() as AddressInfo).port}`;
      const durableKey = 'durable-adm-tx-key-999';
      let originalTxId = '';

      try {
        const ownerS = await jsonFetch(base1, '/api/auth/session', {
          method: 'POST',
          body: { firebaseIdToken: 'fb-owner-p', role: 'HOST' },
        });
        const u1S = await jsonFetch(base1, '/api/auth/session', {
          method: 'POST',
          body: { firebaseIdToken: 'fb-u1-p', role: 'VIEWER' },
        });
        const u2S = await jsonFetch(base1, '/api/auth/session', {
          method: 'POST',
          body: { firebaseIdToken: 'fb-u2-p', role: 'VIEWER' },
        });
        assert.equal(ownerS.status, 200);
        assert.equal(u1S.status, 200);
        assert.equal(u2S.status, 200);

        const oToken = ownerS.body.token as string;
        const rToken = u1S.body.token as string;

        // Pagination & source metadata
        const page1 = await jsonFetch(base1, '/api/admin/users?page=1&limit=2', { token: oToken });
        assert.equal(page1.status, 200);
        assert.equal(page1.body.source, 'backend');
        assert.equal(page1.body.page, 1);
        assert.equal(page1.body.limit, 2);
        assert.equal(page1.body.users.length, 2);
        assert.ok(page1.body.total >= 3);
        assert.ok(page1.body.totalPages >= 2);

        // UID search
        const uidSearch = await jsonFetch(base1, '/api/admin/users?q=persist-user-02', { token: oToken });
        assert.equal(uidSearch.status, 200);
        assert.equal(uidSearch.body.users.length, 1);
        assert.equal(uidSearch.body.users[0].id, 'persist-user-02');
        assert.equal(uidSearch.body.users[0].source, 'backend');

        // Unauthorized user blocked from coin adjustment
        const unauthAdjust = await jsonFetch(base1, '/api/admin/wallet/adjust', {
          method: 'POST',
          token: rToken,
          body: { userId: 'persist-user-02', mode: 'add', amount: 100, reason: 'Unauthorized attempt' },
        });
        assert.equal(unauthAdjust.status, 403, 'Non-admin cannot transfer coins');

        // Valid admin coin add records adminUid and returns txId
        const add1 = await jsonFetch(base1, '/api/admin/wallet/adjust', {
          method: 'POST',
          token: oToken,
          headers: { 'Idempotency-Key': durableKey },
          body: { userId: 'persist-user-02', mode: 'add', amount: 250, reason: 'Event reward' },
        });
        assert.equal(add1.status, 200);
        assert.equal(add1.body.coins, 250);
        assert.equal(add1.body.transaction.adminUid, 'owner-uid-p');
        assert.ok(add1.body.transaction.id);
        originalTxId = add1.body.transaction.id as string;

        // createIfMissing initializes valid Firestore-only UID safely
        const initUid = await jsonFetch(base1, '/api/admin/wallet/adjust', {
          method: 'POST',
          token: oToken,
          body: {
            userId: 'fb_only_uid_777',
            mode: 'add',
            amount: 120,
            reason: 'Initial creator grant',
            createIfMissing: true,
            targetName: 'Firestore Creator',
            targetEmail: 'creator777@example.com',
          },
        });
        assert.equal(initUid.status, 200);
        assert.equal(initUid.body.coins, 120);
        assert.equal(initUid.body.transaction.adminUid, 'owner-uid-p');

        // Filtered ledger query
        const filteredTx = await jsonFetch(base1, '/api/admin/wallet/transactions?userId=persist-user-02&limit=5', {
          token: oToken,
        });
        assert.equal(filteredTx.status, 200);
        assert.equal(filteredTx.body.transactions.length, 1);
        assert.equal(filteredTx.body.transactions[0].id, originalTxId);
        assert.equal(filteredTx.body.transactions[0].adminUid, 'owner-uid-p');

        // Public agency endpoint remains strictly active-only & contact-free
        const pubCheck = await jsonFetch(base1, '/api/genc/agencies?status=active');
        assert.equal(pubCheck.status, 200);
        assert.ok(Array.isArray(pubCheck.body.agencies));
      } finally {
        await new Promise<void>((resolve) => srv1.close(() => resolve()));
      }

      // Give async flush a moment if needed and restart brand new app instance on same state file
      const app2 = createApp({ persistencePath: adminPersistFile, verifyFirebaseToken: makeVerifier() });
      const srv2 = await new Promise<http.Server>((resolve) => {
        const s = app2.listen(0, '127.0.0.1', () => resolve(s));
      });
      const base2 = `http://127.0.0.1:${(srv2.address() as AddressInfo).port}`;
      try {
        const ownerS2 = await jsonFetch(base2, '/api/auth/session', {
          method: 'POST',
          body: { firebaseIdToken: 'fb-owner-p', role: 'HOST' },
        });
        assert.equal(ownerS2.status, 200);
        const oToken2 = ownerS2.body.token as string;

        // Replaying the same Idempotency-Key after restart must NOT double-credit
        const replayAfterRestart = await jsonFetch(base2, '/api/admin/wallet/adjust', {
          method: 'POST',
          token: oToken2,
          headers: { 'Idempotency-Key': durableKey },
          body: { userId: 'persist-user-02', mode: 'add', amount: 250, reason: 'Event reward' },
        });
        assert.equal(replayAfterRestart.status, 200);
        assert.equal(replayAfterRestart.body.duplicate, true, 'Duplicate key blocked after server restart');
        assert.equal(replayAfterRestart.body.coins, 250, 'Balance must not double-credit after restart');
        assert.equal(replayAfterRestart.body.transaction.id, originalTxId);
      } finally {
        await new Promise<void>((resolve) => srv2.close(() => resolve()));
      }
    } finally {
      fs.rmSync(adminTmpDir, { recursive: true, force: true });
    }

    // 29. PK Battle & AR Filters Server-Authoritative Upgrade Tests
    const pkTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sunoparty-pk-'));
    const pkPersistFile = path.join(pkTmpDir, 'pk-store.json');
    try {
      const makePkVerifier = () => async (tok: string) => {
        if (tok === 'pk-super-admin') {
          return {
            uid: 'uid-pk-admin',
            email: 'appdeveloper2211@gmail.com',
            emailVerified: true,
            name: 'Sunoparty Owner',
          };
        }
        if (tok === 'pk-host-a') return { uid: 'uid-pk-a', email: 'hosta@test.local', name: 'Host Alpha' };
        if (tok === 'pk-host-b') return { uid: 'uid-pk-b', email: 'hostb@test.local', name: 'Host Beta' };
        if (tok === 'pk-host-c') return { uid: 'uid-pk-c', email: 'hostc@test.local', name: 'Host Gamma' };
        if (tok === 'pk-fan') return { uid: 'uid-pk-fan', email: 'fan@test.local', name: 'Top Fan' };
        if (tok === 'pk-guest') return { uid: 'uid-pk-guest', email: 'guest@test.local', name: 'Guest Nova' };
        throw new Error('Invalid token');
      };

      const pkApp = createApp({ persistencePath: pkPersistFile, verifyFirebaseToken: makePkVerifier() });
      const pkSrv = await new Promise<http.Server>((resolve) => {
        const s = pkApp.listen(0, '127.0.0.1', () => resolve(s));
      });
      const pkBase = `http://127.0.0.1:${(pkSrv.address() as AddressInfo).port}`;

      try {
        const cfgRes = await jsonFetch(pkBase, '/api/pk/config');
        assert.equal(cfgRes.status, 200);
        assert.equal(cfgRes.body.settings.pkEnabled, true);
        assert.equal(cfgRes.body.settings.defaultDurationSeconds, 300, 'Default PK duration is 5 minutes (300s)');
        assert.ok(cfgRes.body.filters.length >= 29, 'All 29 AR filters seeded in catalog');
        const categories = new Set(cfgRes.body.filters.map((f: any) => f.category));
        for (const cat of ['Fun', 'Fantasy', 'Face Effects', 'Seasonal', 'Camera Effects']) {
          assert.ok(categories.has(cat), `AR filter category present: ${cat}`);
        }

        const [sA, sB, sC, sFan, sGuest, sAdmin] = await Promise.all([
          jsonFetch(pkBase, '/api/auth/session', { method: 'POST', body: { firebaseIdToken: 'pk-host-a', role: 'HOST' } }),
          jsonFetch(pkBase, '/api/auth/session', { method: 'POST', body: { firebaseIdToken: 'pk-host-b', role: 'HOST' } }),
          jsonFetch(pkBase, '/api/auth/session', { method: 'POST', body: { firebaseIdToken: 'pk-host-c', role: 'HOST' } }),
          jsonFetch(pkBase, '/api/auth/session', { method: 'POST', body: { firebaseIdToken: 'pk-fan', role: 'VIEWER' } }),
          jsonFetch(pkBase, '/api/auth/session', { method: 'POST', body: { firebaseIdToken: 'pk-guest', role: 'VIEWER' } }),
          jsonFetch(pkBase, '/api/auth/session', { method: 'POST', body: { firebaseIdToken: 'pk-super-admin', role: 'HOST' } }),
        ]);

        const [stA, stB, stC] = await Promise.all([
          jsonFetch(pkBase, '/api/live/streams', { method: 'POST', token: sA.body.token, body: { title: 'Alpha Live', category: 'Popular' } }),
          jsonFetch(pkBase, '/api/live/streams', { method: 'POST', token: sB.body.token, body: { title: 'Beta Live', category: 'Popular' } }),
          jsonFetch(pkBase, '/api/live/streams', { method: 'POST', token: sC.body.token, body: { title: 'Gamma Live', category: 'Popular' } }),
        ]);
        const streamA = stA.body.stream.id as string;
        const streamB = stB.body.stream.id as string;
        const streamC = stC.body.stream.id as string;

        const oppsRes = await jsonFetch(pkBase, '/api/pk/opponents?q=Beta', { token: sA.body.token });
        assert.equal(oppsRes.status, 200);
        assert.ok(oppsRes.body.opponents.some((o: any) => o.streamId === streamB));

        const invRes = await jsonFetch(pkBase, '/api/pk/invite', {
          method: 'POST',
          token: sA.body.token,
          body: { streamId: streamA, opponentStreamId: streamB, mode: '1v1', durationSeconds: 180 },
        });
        assert.equal(invRes.status, 201);
        const battleId = invRes.body.battle.id as string;
        assert.equal(invRes.body.battle.status, 'pending');

        // Conflicting PK invite to busy Host B must return 409
        const conflictRes = await jsonFetch(pkBase, '/api/pk/invite', {
          method: 'POST',
          token: sC.body.token,
          body: { streamId: streamC, opponentStreamId: streamB, mode: 'friendly', durationSeconds: 180 },
        });
        assert.equal(conflictRes.status, 409, 'Conflicting PK invite rejected when target host is busy');

        // Host B accepts -> enters 3s countdown
        const accRes = await jsonFetch(pkBase, `/api/pk/battles/${battleId}/respond`, {
          method: 'POST',
          token: sB.body.token,
          body: { decision: 'accept' },
        });
        assert.equal(accRes.status, 200);
        assert.equal(accRes.body.battle.status, 'countdown');

        // Wait for real server countdown transition (countdown -> active)
        await new Promise((r) => setTimeout(r, 3250));
        const activeCheck = await jsonFetch(pkBase, `/api/pk/battles/${battleId}`);
        assert.equal(activeCheck.status, 200);
        assert.equal(activeCheck.body.battle.status, 'active', 'Battle transitions from countdown to active');

        // Top up Fan and send idempotent PK gift
        const fanTopup = await jsonFetch(pkBase, '/api/wallet/topup', {
          method: 'POST',
          token: sFan.body.token,
          body: { coins: 500, title: 'PK Support Pack' },
        });
        assert.equal(fanTopup.status, 200);

        const giftRes1 = await jsonFetch(pkBase, `/api/pk/battles/${battleId}/gift`, {
          method: 'POST',
          token: sFan.body.token,
          headers: { 'Idempotency-Key': 'pk-idem-test-001' },
          body: { team: 'A', giftId: 'g-rose', count: 2 },
        });
        assert.equal(giftRes1.status, 200);
        const coinsAfter1 = giftRes1.body.coins as number;
        const scoreAfter1 = giftRes1.body.battle.hostA.score as number;
        assert.ok(coinsAfter1 < 500, 'Coins deducted server-side for PK gift');
        assert.ok(scoreAfter1 > 0, 'Team A score credited server-side');

        // Replay same Idempotency-Key -> ZERO double-charge, ZERO double-score
        const giftRes2 = await jsonFetch(pkBase, `/api/pk/battles/${battleId}/gift`, {
          method: 'POST',
          token: sFan.body.token,
          headers: { 'Idempotency-Key': 'pk-idem-test-001' },
          body: { team: 'A', giftId: 'g-rose', count: 2 },
        });
        assert.equal(giftRes2.status, 200);
        assert.equal(giftRes2.body.duplicate, true, 'Duplicate PK gift blocked');
        assert.equal(giftRes2.body.coins, coinsAfter1, 'Coins not double-charged');
        assert.equal(giftRes2.body.battle.hostA.score, scoreAfter1, 'Score not double-counted');

        // Guest PK invite, duplicate invite 409, accept -> sync into Team A guests, targeted gift, leave cleanup
        const guestJoinRes = await jsonFetch(pkBase, `/api/live/streams/${streamA}/join`, {
          method: 'POST',
          token: sGuest.body.token,
        });
        assert.equal(guestJoinRes.status, 200, 'Guest joined Team A stream');

        const invGuest1 = await jsonFetch(pkBase, `/api/live/streams/${streamA}/action`, {
          method: 'POST',
          token: sA.body.token,
          body: { action: 'invite_guest', targetUserId: 'uid-pk-guest', targetUsername: 'Guest Nova' },
        });
        assert.equal(invGuest1.status, 200, 'Host A invited Guest Nova');

        const invGuestDup = await jsonFetch(pkBase, `/api/live/streams/${streamA}/action`, {
          method: 'POST',
          token: sA.body.token,
          body: { action: 'invite_guest', targetUserId: 'uid-pk-guest', targetUsername: 'Guest Nova' },
        });
        assert.equal(invGuestDup.status, 409, 'Duplicate guest invite blocked with 409');

        const accGuestRes = await jsonFetch(pkBase, `/api/live/streams/${streamA}/action`, {
          method: 'POST',
          token: sGuest.body.token,
          body: { action: 'accept_guest_invite' },
        });
        assert.equal(accGuestRes.status, 200, 'Guest Nova accepted invite');

        const pkWithGuest = await jsonFetch(pkBase, `/api/pk/battles/${battleId}`);
        assert.equal(pkWithGuest.status, 200);
        const syncedGuest = (pkWithGuest.body.battle.hostA.guests || []).find(
          (g: any) => g.userId === 'uid-pk-guest'
        );
        assert.ok(syncedGuest, 'Accepted guest synced into active PK Team A guests');
        assert.equal(syncedGuest.seatIndex, 0, 'Synced guest assigned seatIndex 0');
        assert.equal(syncedGuest.connected, true, 'Synced guest marked connected');

        const giftToGuest = await jsonFetch(pkBase, `/api/pk/battles/${battleId}/gift`, {
          method: 'POST',
          token: sFan.body.token,
          headers: { 'Idempotency-Key': 'pk-idem-guest-002' },
          body: { team: 'A', giftId: 'g-rose', count: 1, recipientUserId: 'uid-pk-guest' },
        });
        assert.equal(giftToGuest.status, 200, 'PK gift targeted to Team A guest succeeded');
        assert.equal(giftToGuest.body.giftEvent.recipientUserId, 'uid-pk-guest');
        assert.equal(giftToGuest.body.giftEvent.recipientName, 'Guest Nova');

        const guestLeaveRes = await jsonFetch(pkBase, `/api/live/streams/${streamA}/leave`, {
          method: 'POST',
          token: sGuest.body.token,
        });
        assert.equal(guestLeaveRes.status, 200, 'Guest Nova left Team A stream');

        const pkAfterLeave = await jsonFetch(pkBase, `/api/pk/battles/${battleId}`);
        assert.equal(
          (pkAfterLeave.body.battle.hostA.guests || []).some((g: any) => g.userId === 'uid-pk-guest'),
          false,
          'Guest removed cleanly from active PK Team A guests on leave'
        );

        // CORS preflight checks for official & owner-scoped preview Sunoparty Vercel origins
        for (const origin of [
          'https://sunoparty-appdeveloper2211-del.vercel.app',
          'https://sunoparty-git-main-appdeveloper2211-del.vercel.app',
        ]) {
          const preflight = await fetch(`${pkBase}/api/auth/session`, {
            method: 'OPTIONS',
            headers: {
              Origin: origin,
              'Access-Control-Request-Method': 'POST',
              'Access-Control-Request-Headers': 'Content-Type,Authorization,X-Requested-With',
            },
          });
          assert.equal(preflight.status, 204, `CORS preflight 204 for ${origin}`);
          assert.equal(
            preflight.headers.get('access-control-allow-origin'),
            origin,
            `CORS allow-origin echoed for ${origin}`
          );
          assert.ok(
            (preflight.headers.get('access-control-allow-headers') || '').includes('X-Requested-With'),
            `CORS allow-headers includes X-Requested-With for ${origin}`
          );
        }

        const scoreABeforeReact = (await jsonFetch(pkBase, `/api/pk/battles/${battleId}`)).body.battle.hostA.score as number;
        const scoreBBeforeReact = (await jsonFetch(pkBase, `/api/pk/battles/${battleId}`)).body.battle.hostB.score as number;

        const reactRes = await jsonFetch(pkBase, `/api/pk/battles/${battleId}/reaction`, {
          method: 'POST',
          token: sFan.body.token,
          body: { team: 'B', count: 3 },
        });
        assert.equal(reactRes.status, 200);
        assert.equal(reactRes.body.reactionsB, 3);

        // Free double-tap reactions must NOT change paid-gift PK scores
        const afterReactBattle = (await jsonFetch(pkBase, `/api/pk/battles/${battleId}`)).body.battle;
        assert.equal(afterReactBattle.hostA.score, scoreABeforeReact, 'Free reaction did not alter Team A score');
        assert.equal(afterReactBattle.hostB.score, scoreBBeforeReact, 'Free reaction did not alter Team B score');

        // Team B gift increases Team B score and populates Team B Top Gifters
        const giftTeamB = await jsonFetch(pkBase, `/api/pk/battles/${battleId}/gift`, {
          method: 'POST',
          token: sFan.body.token,
          headers: { 'Idempotency-Key': 'pk-idem-teamb-003' },
          body: { team: 'B', giftId: 'g-rose', count: 1 },
        });
        assert.equal(giftTeamB.status, 200, 'Team B gift succeeded');
        assert.ok(giftTeamB.body.battle.hostB.score > scoreBBeforeReact, 'Team B score increased');
        assert.ok(
          giftTeamB.body.battle.hostB.topContributors.some((c: any) => c.userId === 'uid-pk-fan'),
          'Team B Top Gifters contains real sender'
        );

        // Verify default PK config durations include 3 / 5 (default) / 10 min
        assert.equal(cfgRes.body.settings.defaultDurationSeconds, 300, 'Default PK duration is 5 minutes');
        for (const dur of [180, 300, 600]) {
          assert.ok(
            cfgRes.body.settings.allowedDurations.includes(dur),
            `Allowed PK durations includes ${dur}s`
          );
        }

        // Server-authoritative, idempotent Double-Tap PK tap-score (separate from giftScore, zero coins deducted)
        const giftScoreABeforeTap = giftTeamB.body.battle.hostA.giftScore as number;
        const tapScoreABefore = (giftTeamB.body.battle.hostA.tapScore || 0) as number;
        const totalScoreABeforeTap = giftTeamB.body.battle.hostA.score as number;
        const tapRes1 = await jsonFetch(pkBase, `/api/pk/battles/${battleId}/tap`, {
          method: 'POST',
          token: sFan.body.token,
          headers: { 'Idempotency-Key': 'pk-tap-idem-001' },
          body: { team: 'A', count: 3 },
        });
        assert.equal(tapRes1.status, 200, 'Double-tap tap-score accepted');
        assert.equal(tapRes1.body.pointsAdded, 3, 'Double-tap added 3 tap points');
        assert.equal(tapRes1.body.battle.hostA.tapScore, tapScoreABefore + 3, 'tapScore incremented separately');
        assert.equal(tapRes1.body.battle.hostA.giftScore, giftScoreABeforeTap, 'giftScore untouched by double-tap');
        assert.equal(tapRes1.body.battle.hostA.score, totalScoreABeforeTap + 3, 'Total score equals giftScore + tapScore');

        // Duplicate tap Idempotency-Key must NOT double-score
        const tapResDup = await jsonFetch(pkBase, `/api/pk/battles/${battleId}/tap`, {
          method: 'POST',
          token: sFan.body.token,
          headers: { 'Idempotency-Key': 'pk-tap-idem-001' },
          body: { team: 'A', count: 3 },
        });
        assert.equal(tapResDup.status, 200);
        assert.equal(tapResDup.body.duplicate, true, 'Duplicate double-tap blocked');
        assert.equal(tapResDup.body.battle.hostA.score, totalScoreABeforeTap + 3, 'Duplicate tap did not double-score');

        // Switch Side must be locked (403) during active battle until host enables allowSwitchSide
        const switchLockedRes = await jsonFetch(pkBase, `/api/pk/battles/${battleId}/switch-side`, {
          method: 'POST',
          token: sA.body.token,
        });
        assert.equal(switchLockedRes.status, 403, 'Switch Side locked by default during active battle');

        const unlockRes = await jsonFetch(pkBase, `/api/pk/battles/${battleId}/settings`, {
          method: 'POST',
          token: sA.body.token,
          body: { allowSwitchSide: true },
        });
        assert.equal(unlockRes.status, 200, 'Host enabled allowSwitchSide');
        assert.equal(unlockRes.body.battle.allowSwitchSide, true);

        const switchOkRes = await jsonFetch(pkBase, `/api/pk/battles/${battleId}/switch-side`, {
          method: 'POST',
          token: sA.body.token,
        });
        assert.equal(switchOkRes.status, 200, 'Atomic Switch Side succeeded');
        assert.equal(switchOkRes.body.battle.hostA.hostUid, 'uid-pk-b', 'Host B moved to Team A');
        assert.equal(switchOkRes.body.battle.hostB.hostUid, 'uid-pk-a', 'Host A moved to Team B');
        assert.notEqual(
          switchOkRes.body.battle.hostA.hostUid,
          switchOkRes.body.battle.hostB.hostUid,
          'No duplicate host after Switch Side'
        );
        // Swap back so Team A remains uid-pk-a for winner assertion below
        const switchBackRes = await jsonFetch(pkBase, `/api/pk/battles/${battleId}/switch-side`, {
          method: 'POST',
          token: sA.body.token,
        });
        assert.equal(switchBackRes.status, 200);
        assert.equal(switchBackRes.body.battle.hostA.hostUid, 'uid-pk-a');

        // Failed gift (insufficient coins) must NOT increase PK score
        const scoreBBeforeFail = switchBackRes.body.battle.hostB.score as number;
        const failGift = await jsonFetch(pkBase, `/api/pk/battles/${battleId}/gift`, {
          method: 'POST',
          token: sFan.body.token,
          headers: { 'Idempotency-Key': 'pk-idem-fail-004' },
          body: { team: 'B', giftId: 'g-castle', count: 99 },
        });
        assert.equal(failGift.status, 400, 'Over-budget PK gift rejected');
        const afterFailBattle = (await jsonFetch(pkBase, `/api/pk/battles/${battleId}`)).body.battle;
        assert.equal(afterFailBattle.hostB.score, scoreBBeforeFail, 'Failed gift did not increase PK score');

        // Open PK match creation + owner cannot join own match (403) + random match never matches self
        const openRes = await jsonFetch(pkBase, '/api/pk/open', {
          method: 'POST',
          token: sC.body.token,
          body: { streamId: streamC, mode: '1v1', durationSeconds: 300, visibility: 'public', allowSwitchSide: false },
        });
        assert.equal(openRes.status, 201, 'Open PK match created');
        const openBattleId = openRes.body.battle.id as string;
        assert.equal(openRes.body.battle.openMatch, true);
        assert.equal(openRes.body.battle.status, 'pending');

        const selfJoinRes = await jsonFetch(pkBase, `/api/pk/battles/${openBattleId}/join`, {
          method: 'POST',
          token: sC.body.token,
          body: { streamId: streamC },
        });
        assert.equal(selfJoinRes.status, 403, 'Match owner blocked from joining own PK match');

        // Clean up Host C open match before checking admin metrics
        const cancelOpenRes = await jsonFetch(pkBase, `/api/pk/battles/${openBattleId}/respond`, {
          method: 'POST',
          token: sC.body.token,
          body: { decision: 'cancel' },
        });
        assert.equal(cancelOpenRes.status, 200);

        // Random match when no eligible opponent is free must NOT match self (404)
        const randomAloneRes = await jsonFetch(pkBase, '/api/pk/random-match', {
          method: 'POST',
          token: sC.body.token,
          body: { streamId: streamC, mode: '1v1', durationSeconds: 300, allowSwitchSide: false },
        });
        assert.equal(randomAloneRes.status, 404, 'Random match returns 404 instead of matching self');

        const reportRes = await jsonFetch(pkBase, `/api/pk/battles/${battleId}/report`, {
          method: 'POST',
          token: sFan.body.token,
          body: { reason: 'Test report verification' },
        });
        assert.equal(reportRes.status, 201);
        const reportId = reportRes.body.report.id as string;

        // End PK battle -> Team A wins
        const endRes = await jsonFetch(pkBase, `/api/pk/battles/${battleId}/end`, {
          method: 'POST',
          token: sA.body.token,
        });
        assert.equal(endRes.status, 200);
        assert.equal(endRes.body.battle.status, 'ended');
        assert.equal(endRes.body.battle.winnerSide, 'A');
        assert.equal(endRes.body.battle.hostA.winStreak, 1, 'Winner winStreak updated to 1');
        assert.equal(endRes.body.battle.hostB.winStreak, 0, 'Runner-up winStreak remains 0');

        // History stats updated
        const histA = await jsonFetch(pkBase, '/api/pk/history/uid-pk-a');
        assert.equal(histA.status, 200);
        assert.equal(histA.body.stats.totalBattles, 1);
        assert.equal(histA.body.stats.wins, 1);
        assert.equal(histA.body.stats.winRate, 100);

        // Rematch request
        const rematchRes = await jsonFetch(pkBase, `/api/pk/battles/${battleId}/rematch`, {
          method: 'POST',
          token: sA.body.token,
        });
        assert.equal(rematchRes.status, 201);
        assert.equal(rematchRes.body.battle.mode, 'rematch');
        assert.equal(rematchRes.body.battle.hostA.winStreak, 1, 'Rematch carries real Team A winStreak');

        // Admin RBAC checks
        const nonAdminOverview = await jsonFetch(pkBase, '/api/admin/pk/overview', { token: sA.body.token });
        assert.equal(nonAdminOverview.status, 403, 'Non-admin rejected from PK admin overview');

        const adminOverview = await jsonFetch(pkBase, '/api/admin/pk/overview', { token: sAdmin.body.token });
        assert.equal(adminOverview.status, 200);
        assert.equal(adminOverview.body.metrics.completedBattles, 1);
        assert.equal(adminOverview.body.metrics.openReports, 1);

        const adminSettings = await jsonFetch(pkBase, '/api/admin/pk/settings', {
          method: 'PUT',
          token: sAdmin.body.token,
          body: { giftPointMultiplier: 2, defaultDurationSeconds: 300 },
        });
        assert.equal(adminSettings.status, 200);
        assert.equal(adminSettings.body.settings.giftPointMultiplier, 2);

        const firstFilterId = cfgRes.body.filters[0].id as string;
        const adminFilter = await jsonFetch(pkBase, `/api/admin/filters/${firstFilterId}`, {
          method: 'PUT',
          token: sAdmin.body.token,
          body: { enabled: false, isPremium: true },
        });
        assert.equal(adminFilter.status, 200);
        assert.equal(adminFilter.body.filter.enabled, false);
        assert.equal(adminFilter.body.filter.isPremium, true);

        const adminResolve = await jsonFetch(pkBase, `/api/admin/pk/reports/${reportId}/resolve`, {
          method: 'POST',
          token: sAdmin.body.token,
          body: { status: 'reviewed' },
        });
        assert.equal(adminResolve.status, 200);
      } finally {
        await new Promise<void>((resolve) => pkSrv.close(() => resolve()));
      }
    } finally {
      fs.rmSync(pkTmpDir, { recursive: true, force: true });
    }

    console.log('ALL BACKEND & SECURITY INTEGRATION TESTS PASSED (100%).');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
