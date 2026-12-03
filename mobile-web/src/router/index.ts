import { createRouter, createWebHistory } from 'vue-router';
import { useSessionStore } from '@/stores/session';

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior() {
    return { top: 0 };
  },
  routes: [
    {
      path: '/',
      redirect: '/discover',
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { public: true },
    },
    {
      path: '/install',
      name: 'install',
      component: () => import('@/views/InstallGuideView.vue'),
      meta: { public: true },
    },
    {
      path: '/discover',
      name: 'discover',
      component: () => import('@/views/DiscoveryView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/live',
      name: 'live',
      component: () => import('@/views/LiveHallView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/moments',
      name: 'moments',
      component: () => import('@/views/MomentsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/moments/:id',
      name: 'moment-detail',
      component: () => import('@/views/MomentDetailView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/videos',
      name: 'short-videos',
      component: () => import('@/views/ShortVideoView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/messages',
      name: 'messages',
      component: () => import('@/views/MessagesView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/messages/chat/:peerId',
      name: 'direct-chat',
      component: () => import('@/views/DirectChatView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/messages/secretary',
      name: 'messages-secretary',
      component: () => import('@/views/SecretaryView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/messages/interactions',
      name: 'messages-interactions',
      component: () => import('@/views/InteractionsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/messages/notifications',
      name: 'messages-notifications',
      component: () => import('@/views/NotificationsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/messages/announcements',
      name: 'messages-announcements',
      component: () => import('@/views/AnnouncementsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/messages/visitors',
      name: 'messages-visitors',
      component: () => import('@/views/VisitorsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/ops',
      name: 'ops',
      component: () => import('@/views/OperationsView.vue'),
      meta: { requiresAuth: true, requiresOps: true },
    },
    {
      path: '/mine',
      name: 'mine',
      component: () => import('@/views/MineView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/wallet',
      name: 'wallet',
      component: () => import('@/views/WalletView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/profile',
      name: 'profile-edit',
      component: () => import('@/views/ProfileEditView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/settings',
      name: 'settings',
      component: () => import('@/views/SettingsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/password',
      name: 'change-password',
      component: () => import('@/views/ChangePasswordView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/about',
      name: 'about',
      component: () => import('@/views/AboutView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/demo-room/:index?',
      name: 'demo-room',
      component: () => import('@/views/DemoRoomView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/room/:roomId',
      name: 'live-room',
      component: () => import('@/views/LiveRoomView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/live/create',
      name: 'live-create',
      component: () => import('@/views/CreateRoomView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/search',
      name: 'user-search',
      component: () => import('@/views/UserSearchView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/report',
      name: 'report',
      component: () => import('@/views/ReportView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/rankings',
      name: 'rankings',
      component: () => import('@/views/RankingsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/user/:userId',
      name: 'public-profile',
      component: () => import('@/views/PublicProfileView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/relations',
      name: 'mine-relations',
      component: () => import('@/views/RelationsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/close-friends',
      name: 'mine-close-friends',
      component: () => import('@/views/CloseFriendsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/posts',
      name: 'mine-posts',
      component: () => import('@/views/MyPostsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/saved',
      name: 'mine-saved',
      component: () => import('@/views/MySavedView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/level',
      name: 'mine-level',
      component: () => import('@/views/LevelView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/tasks',
      name: 'mine-tasks',
      component: () => import('@/views/TasksView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/guard',
      name: 'mine-guard',
      component: () => import('@/views/GuardView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/creator',
      name: 'mine-creator',
      component: () => import('@/views/CreatorCenterView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/identity',
      name: 'mine-identity',
      component: () => import('@/views/IdentityVerifyView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/services',
      name: 'mine-services',
      component: () => import('@/views/BusinessServicesView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/bills',
      name: 'mine-bills',
      component: () => import('@/views/BillsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/nobles',
      name: 'mine-nobles',
      component: () => import('@/views/NobleView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/costumes',
      name: 'mine-costumes',
      component: () => import('@/views/CostumeShopView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/guild',
      name: 'mine-guild',
      component: () => import('@/views/GuildView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/referral',
      name: 'mine-referral',
      component: () => import('@/views/ReferralView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/blacklist',
      name: 'mine-blacklist',
      component: () => import('@/views/BlacklistView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/settings/notifications',
      name: 'mine-notification-settings',
      component: () => import('@/views/NotificationSettingsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/youth-mode',
      name: 'mine-youth-mode',
      component: () => import('@/views/YouthModeView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/qualification',
      name: 'mine-qualification',
      component: () => import('@/views/QualificationView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mine/help',
      name: 'mine-help',
      component: () => import('@/views/HelpView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/discover',
    },
  ],
});

router.beforeEach(async (to) => {
  const session = useSessionStore();

  if (to.meta.requiresAuth && !session.isAuthenticated) {
    return {
      name: 'login',
      query: { redirect: to.fullPath },
    };
  }

  if (to.name === 'login' && session.isAuthenticated) {
    return { name: 'discover' };
  }

  if (to.meta.requiresOps && !session.canManageOperations) {
    await session.hydrateAccount();
    if (!session.canManageOperations) {
      return { name: 'discover' };
    }
  }

  return true;
});

export default router;
