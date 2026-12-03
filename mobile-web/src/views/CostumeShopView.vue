<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, CheckCircle2, Info } from 'lucide-vue-next';
import { PlatformHttpError, newUuidV4 } from '@/api/client';
import { platformApi } from '@/api/platform';
import ModalDialog from '@/components/ModalDialog.vue';
import { LocalOutbox } from '@/services/outbox';
import { useSessionStore } from '@/stores/session';
import type { CostumeItemInfo, UserCostumeInfo } from '@/types/platform';

interface PendingCostumeBuy {
  requestId: string;
  costumeId: string;
}

interface DisplayShopItem {
  id: string;
  category: string;
  name: string;
  image: string;
  roses: number;
  priceCoins: number;
  isReference: boolean;
  raw?: CostumeItemInfo;
}

/** 对齐 Android QumiCostumeCatalog 的分类与装扮资源目录 */
const referenceCatalog: Record<string, Array<{ name: string; roses: number; image: string }>> = {
  头像框: [
    { name: '粉红天使', roses: 14, image: '/assets/qumi_shop_frame_angel.png' },
    { name: '晚宝', roses: 15, image: '/assets/qumi_shop_frame_night.png' },
    { name: '第一神豪', roses: 18, image: '/assets/qumi_shop_frame_crown.png' },
    { name: '帝之皇冠', roses: 26, image: '/assets/qumi_shop_frame_emperor.png' },
    { name: '荷鲁斯之眼', roses: 99, image: '/assets/qumi_shop_frame_horus.png' },
    { name: '炫紫天使', roses: 13, image: '/assets/qumi_shop_frame_purple.png' },
  ],
  聊天气泡: [
    { name: '紫气东来', roses: 9, image: '/assets/qumi_shop_bubble_purple.png' },
    { name: '夏日浪漫', roses: 66, image: '/assets/qumi_shop_bubble_summer.png' },
    { name: '炫彩皇冠', roses: 18, image: '/assets/qumi_shop_bubble_crown.png' },
    { name: '蓝色流星', roses: 99, image: '/assets/qumi_shop_bubble_star.png' },
  ],
  进场特效: [
    { name: '蜜友', roses: 200, image: '/assets/qumi_shop_entry_friend.png' },
    { name: '玫瑰信约', roses: 66, image: '/assets/qumi_shop_entry_rose.png' },
    { name: '赴约男', roses: 9, image: '/assets/qumi_shop_entry_date.png' },
    { name: '独角兽-进场', roses: 16, image: '/assets/qumi_shop_entry_unicorn.png' },
    { name: '甜蜜星境进场', roses: 23, image: '/assets/qumi_shop_entry_sweet.png' },
    { name: '春日进场', roses: 33, image: '/assets/qumi_shop_entry_spring.png' },
  ],
  荣誉座驾: [
    { name: '红旗', roses: 149, image: '/assets/qumi_shop_car_flag.png' },
    { name: '灵魂战车', roses: 99, image: '/assets/qumi_shop_car_soul.png' },
    { name: '一鹿有你', roses: 99, image: '/assets/qumi_shop_car_deer.png' },
    { name: '空军一号', roses: 199, image: '/assets/qumi_shop_car_air.png' },
    { name: '花路喵车', roses: 66, image: '/assets/qumi_shop_car_cat.png' },
    { name: '炫酷超跑', roses: 299, image: '/assets/qumi_shop_car_sport.png' },
  ],
  靓号: [],
  勋章: [],
  开通广播: [],
  名片: [],
  头饰: [],
};

const router = useRouter();
const session = useSessionStore();

const mode = ref<'shop' | 'owned'>('shop');
const selectedCategoryIdx = ref(0);
const selectedItemIdx = ref(0);
const catalog = ref<CostumeItemInfo[]>([]);
const ownedList = ref<UserCostumeInfo[]>([]);
const loading = ref(true);
const busy = ref(false);
const buyTarget = ref<CostumeItemInfo | null>(null);

const categoryNames = computed(() => {
  const base = Object.keys(referenceCatalog);
  const extra = new Set<string>();
  catalog.value.forEach((item) => {
    if (item.category && !base.includes(item.category)) {
      extra.add(item.category);
    }
  });
  return [...base, ...Array.from(extra)];
});

const activeCategory = computed(() => categoryNames.value[selectedCategoryIdx.value] ?? '头像框');

const ownedIds = computed(() => new Set(ownedList.value.map((o) => o.costumeId)));

/** 根据商品名或分类兜底匹配本地高清装扮图 */
function resolveCostumeImage(name: string, category: string, assetUrl?: string): string {
  if (assetUrl && assetUrl.trim()) return assetUrl;
  for (const list of Object.values(referenceCatalog)) {
    const found = list.find((i) => i.name === name);
    if (found) return found.image;
  }
  if (category.includes('气泡')) return '/assets/qumi_shop_bubble.png';
  if (category.includes('进场')) return '/assets/qumi_shop_entry.png';
  if (category.includes('座驾')) return '/assets/qumi_shop_car.png';
  return '/assets/qumi_shop_frame_angel.png';
}

const currentProducts = computed<DisplayShopItem[]>(() => {
  const cat = activeCategory.value;
  const backendItems = catalog.value.filter((i) => i.category === cat);
  if (backendItems.length > 0) {
    return backendItems.map((i) => ({
      id: i.id,
      category: cat,
      name: i.name,
      image: resolveCostumeImage(i.name, cat, i.assetUrl),
      roses: i.priceCoins,
      priceCoins: i.priceCoins,
      isReference: false,
      raw: i,
    }));
  }
  const refs = referenceCatalog[cat] ?? [];
  return refs.map((r, idx) => ({
    id: `ref-${cat}-${idx}`,
    category: cat,
    name: r.name,
    image: r.image,
    roses: r.roses,
    priceCoins: r.roses,
    isReference: true,
  }));
});

const selectedProduct = computed<DisplayShopItem | null>(() => {
  const list = currentProducts.value;
  if (list.length === 0) return null;
  const idx = Math.min(list.length - 1, Math.max(0, selectedItemIdx.value));
  return list[idx] ?? null;
});

function selectCategory(idx: number) {
  selectedCategoryIdx.value = idx;
  selectedItemIdx.value = 0;
}

function outbox() {
  return new LocalOutbox<PendingCostumeBuy>('costume_purchase', session.user?.id || 0);
}

async function loadAll() {
  loading.value = true;
  try {
    const [catRows, myRows] = await Promise.all([
      platformApi.costumeCatalog().catch(() => [] as CostumeItemInfo[]),
      session.token ? platformApi.myCostumes(session.token).catch(() => [] as UserCostumeInfo[]) : Promise.resolve([] as UserCostumeInfo[]),
    ]);
    catalog.value = catRows;
    ownedList.value = myRows;
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '装扮商城加载失败');
  } finally {
    loading.value = false;
  }
}

async function confirmBuy() {
  if (!session.token || !buyTarget.value || busy.value) return;
  const item = buyTarget.value;
  const box = outbox();
  let cmd = box.load();
  if (!cmd || cmd.costumeId !== item.id) {
    cmd = { requestId: newUuidV4(), costumeId: item.id };
    box.save(cmd);
  }
  busy.value = true;
  try {
    await platformApi.purchaseCostume(session.token, cmd.costumeId, cmd.requestId);
    box.clear();
    buyTarget.value = null;
    session.showToast(`已成功购买「${item.name}」`);
    await Promise.all([loadAll(), session.refreshWallet()]);
  } catch (err) {
    if (err instanceof PlatformHttpError && err.statusCode >= 400 && err.statusCode < 500) {
      box.clear();
    }
    session.showToast(err instanceof Error ? err.message : '购买未确认，请重试');
  } finally {
    busy.value = false;
  }
}

async function handleEquip(costumeId: string) {
  if (!session.token || busy.value) return;
  busy.value = true;
  try {
    await platformApi.equipCostume(session.token, costumeId);
    session.showToast('装扮佩戴已生效');
    await loadAll();
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '佩戴失败');
  } finally {
    busy.value = false;
  }
}

onMounted(() => {
  void loadAll();
});
</script>

<template>
  <div class="shop-page">
    <header class="shop-header">
      <button type="button" class="back-btn qumi-press" aria-label="返回" @click="router.back()">
        <ArrowLeft :size="22" color="#FFFFFF" />
      </button>
      <button
        type="button"
        class="mode-tab align-end qumi-press"
        :class="{ active: mode === 'shop' }"
        @click="mode = 'shop'"
      >
        装扮商城
      </button>
      <button
        type="button"
        class="mode-tab align-start qumi-press"
        :class="{ active: mode === 'owned' }"
        @click="mode = 'owned'"
      >
        我的装扮
      </button>
      <span class="header-spacer" />
    </header>

    <template v-if="mode === 'owned'">
      <div v-if="ownedList.length === 0" class="owned-empty">
        <Info :size="46" color="#AAB3BC" />
        <strong>装扮列表暂不可用</strong>
        <span>当前平台尚未接入装扮库存接口</span>
      </div>
      <main v-else class="qumi-container owned-body">
        <div class="product-grid">
          <article v-for="row in ownedList" :key="row.id" class="product-card">
            <img
              :src="resolveCostumeImage(row.costume.name, row.costume.category, row.costume.assetUrl)"
              :alt="row.costume.name"
              class="product-img"
            />
            <strong class="product-name">{{ row.costume.name }}</strong>
            <div class="owned-foot">
              <span v-if="row.equipped" class="equip-status on">
                <CheckCircle2 :size="12" /> 佩戴中
              </span>
              <button
                v-else
                type="button"
                class="equip-btn qumi-press"
                :disabled="busy"
                @click="handleEquip(row.costumeId)"
              >
                立即佩戴
              </button>
            </div>
          </article>
        </div>
      </main>
    </template>

    <template v-else>
      <!-- 顶部 145px 装扮预览舞台 -->
      <section class="preview-stage">
        <img
          v-if="selectedProduct"
          :src="selectedProduct.image"
          :alt="selectedProduct.name"
          class="preview-img"
        />
        <Info v-else :size="44" color="#AAB3BC" />
      </section>

      <!-- 底部圆角面板 -->
      <section class="shop-panel">
        <div class="qumi-container panel-main">
          <div class="category-scroll">
            <button
              v-for="(cat, idx) in categoryNames"
              :key="cat"
              type="button"
              class="category-tab qumi-press"
              :class="{ active: selectedCategoryIdx === idx }"
              @click="selectCategory(idx)"
            >
              <span>{{ cat }}</span>
              <i class="cat-underline" />
            </button>
          </div>

          <div v-if="currentProducts.length === 0" class="category-empty">
            <span>该分类商品目录暂未接入</span>
          </div>

          <div v-else class="product-grid">
            <button
              v-for="(item, idx) in currentProducts"
              :key="item.id"
              type="button"
              class="product-card qumi-press"
              :class="{ selected: selectedItemIdx === idx }"
              @click="selectedItemIdx = idx"
            >
              <img :src="item.image" :alt="item.name" class="product-img" loading="lazy" />
              <strong class="product-name">{{ item.name }}</strong>
              <span class="product-price">
                {{ item.isReference ? `参考价 ${item.roses} 玫瑰` : `${item.priceCoins} 金币` }}
              </span>
            </button>
          </div>
        </div>

        <footer class="shop-footer">
          <div class="qumi-container">
            <div class="ref-notice-row">
              <span class="ref-badge">{{ selectedProduct?.isReference !== false ? '参考目录' : '商城直购' }}</span>
              <span class="ref-text">
                {{
                  selectedProduct?.isReference !== false
                    ? '  商品和价格未在本平台上架'
                    : `  当前可用余额 ${session.wallet?.balance ?? 0} 金币`
                }}
              </span>
            </div>
            <div class="buy-bar-row">
              <div class="buy-bar-meta">
                <strong>{{ selectedProduct?.name || activeCategory }}</strong>
                <span>
                  {{
                    selectedProduct
                      ? selectedProduct.isReference
                        ? `参考价 ${selectedProduct.roses} 玫瑰 · 未在本平台上架`
                        : `售价 ${selectedProduct.priceCoins} 金币`
                      : '该分类商品目录尚未接入'
                  }}
                </span>
              </div>
              <button
                v-if="selectedProduct && !selectedProduct.isReference && selectedProduct.raw"
                type="button"
                class="action-btn primary qumi-press"
                :disabled="busy || ownedIds.has(selectedProduct.id)"
                @click="ownedIds.has(selectedProduct.id) ? (mode = 'owned') : (buyTarget = selectedProduct.raw)"
              >
                {{ ownedIds.has(selectedProduct.id) ? '已拥有' : '立即购买' }}
              </button>
              <button v-else type="button" class="action-btn" disabled>
                未开放购买
              </button>
            </div>
          </div>
        </footer>
      </section>
    </template>

    <ModalDialog
      :open="buyTarget !== null"
      :title="`购买装扮「${buyTarget?.name ?? ''}」`"
      :message="`将从钱包扣除 ${buyTarget?.priceCoins ?? 0} 金币（当前余额 ${session.wallet?.balance ?? 0} 金币），确认购买吗？`"
      confirm-label="确认购买"
      dismiss-label="取消"
      :confirm-disabled="busy"
      @confirm="confirmBuy"
      @dismiss="buyTarget = null"
    />
  </div>
</template>

<style scoped>
.shop-page {
  min-height: 100dvh;
  background: var(--stage, #14191d);
  color: #ffffff;
  display: flex;
  flex-direction: column;
}

.shop-header {
  height: calc(58px + var(--safe-top));
  padding: var(--safe-top) 6px 0;
  display: flex;
  align-items: center;
}

.back-btn {
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
}

.mode-tab {
  flex: 1;
  font-size: 18px;
  color: #aab3bc;
  font-weight: 400;
}

.mode-tab.align-end {
  text-align: right;
}

.mode-tab.align-start {
  text-align: left;
  padding-left: 20px;
}

.mode-tab.active {
  color: #ffffff;
  font-weight: 600;
}

.header-spacer {
  width: 24px;
}

.owned-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 40px 20px;
}

.owned-empty strong {
  font-size: 18px;
  font-weight: 500;
  color: #ffffff;
}

.owned-empty span {
  font-size: 14px;
  color: #aab3bc;
}

.owned-body {
  flex: 1;
  padding: 14px;
}

.preview-stage {
  height: 145px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.preview-img {
  width: 220px;
  height: 145px;
  object-fit: contain;
}

.shop-panel {
  flex: 1;
  border-radius: 22px 22px 0 0;
  background: var(--stage-surface, #22282c);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.panel-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  width: 100%;
}

.category-scroll {
  display: flex;
  align-items: center;
  gap: 24px;
  overflow-x: auto;
  padding: 14px;
  scrollbar-width: none;
}

.category-scroll::-webkit-scrollbar {
  display: none;
}

.category-tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  color: #aab3bc;
  font-size: 15px;
  font-weight: 400;
}

.category-tab.active {
  color: #ffffff;
  font-weight: 600;
}

.cat-underline {
  width: 18px;
  height: 3px;
  border-radius: 999px;
  background: transparent;
}

.category-tab.active .cat-underline {
  background: #ffffff;
}

.category-empty {
  flex: 1;
  min-height: 220px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #aab3bc;
  font-size: 15px;
}

.product-grid {
  padding: 4px 14px 14px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

@media (min-width: 600px) {
  .product-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.product-card {
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.15);
  padding: 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  text-align: center;
}

.product-card.selected {
  border: 1.5px solid var(--accent-bright, #8c63f6);
}

.product-img {
  width: 100%;
  height: 92px;
  border-radius: 10px;
  object-fit: contain;
}

.product-name {
  font-size: 13px;
  font-weight: 600;
  color: #ffffff;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.product-price {
  font-size: 12px;
  color: #aab3bc;
}

.owned-foot {
  margin-top: 2px;
}

.equip-status.on {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  color: #34d399;
}

.equip-btn {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--accent);
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
}

.shop-footer {
  background: var(--stage-surface, #22282c);
  padding-bottom: var(--safe-bottom);
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.ref-notice-row {
  height: 44px;
  padding: 0 14px;
  display: flex;
  align-items: center;
}

.ref-badge {
  background: #ff6468;
  color: #ffffff;
  font-size: 12px;
  padding: 3px 7px;
  border-radius: 6px;
}

.ref-text {
  font-size: 13px;
  font-weight: 500;
  color: #ffffff;
  white-space: pre;
}

.buy-bar-row {
  height: 84px;
  padding: 0 16px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.buy-bar-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.buy-bar-meta strong {
  font-size: 19px;
  font-weight: 600;
  color: #ffffff;
}

.buy-bar-meta span {
  font-size: 13px;
  color: #aab3bc;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.action-btn {
  height: 40px;
  padding: 0 16px;
  border-radius: var(--radius-card, 16px);
  background: rgba(255, 255, 255, 0.12);
  color: rgba(255, 255, 255, 0.45);
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
}

.action-btn.primary {
  background: var(--accent);
  color: #ffffff;
}
</style>
