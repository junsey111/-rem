<script setup lang="ts">
import { computed, ref } from 'vue';
import { X } from 'lucide-vue-next';
import GiftArtwork from '@/components/GiftArtwork.vue';
import type { Gift, GiftCategory } from '@/types/platform';

const props = withDefaults(
  defineProps<{
    open: boolean;
    gifts: Gift[];
    selectedId: string | null;
    balance: number | null;
    busy?: boolean;
    demo?: boolean;
    appearance?: 'live' | 'dm';
  }>(),
  {
    busy: false,
    demo: false,
    appearance: 'live',
  },
);

const emit = defineEmits<{
  select: [giftId: string];
  send: [];
  dismiss: [];
  recharge: [];
}>();

const categories: Array<{ key: 'all' | GiftCategory; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'recommend', label: '推荐' },
  { key: 'heart', label: '心意' },
  { key: 'party', label: '派对' },
  { key: 'premium', label: '典藏' },
];

const activeCategory = ref<'all' | GiftCategory>('all');
const isDm = computed(() => props.appearance === 'dm');

const visibleGifts = computed(() => {
  if (activeCategory.value === 'all') return props.gifts;
  return props.gifts.filter((g) => g.category === activeCategory.value);
});

const selectedGift = computed(() => props.gifts.find((g) => g.id === props.selectedId) || null);

const enoughBalance = computed(() => {
  if (props.demo) return true;
  if (props.balance === null || !selectedGift.value) return false;
  return props.balance >= selectedGift.value.coinPrice;
});

const sendLabel = computed(() => {
  if (props.busy) return '赠送中';
  if (!selectedGift.value) return '选择礼物';
  if (!enoughBalance.value) return '余额不足，去充值';
  if (props.demo) return '演示赠送';
  return `赠送 ${selectedGift.value.coinPrice} 金币`;
});

// 1:1 对齐 QumiGiftPicker.kt resolveGiftTier 档位色调
function tierSpec(gift: Gift): { text: string | null; bg: string; color: string; aura: string } {
  if (gift.coinPrice >= 3000 || gift.category === 'premium') {
    return {
      text: '传说',
      bg: 'rgba(243, 195, 90, 0.92)',
      color: '#281A04',
      aura: 'rgba(255, 211, 107, 0.42)',
    };
  }
  if (gift.coinPrice >= 1000) {
    return {
      text: '臻藏',
      bg: 'rgba(138, 95, 245, 0.92)',
      color: '#FFFFFF',
      aura: 'rgba(179, 136, 255, 0.36)',
    };
  }
  if (gift.coinPrice >= 200) {
    return {
      text: '华礼',
      bg: 'rgba(37, 189, 164, 0.92)',
      color: '#04261F',
      aura: 'rgba(75, 227, 199, 0.32)',
    };
  }
  return {
    text: null,
    bg: 'transparent',
    color: 'transparent',
    aura: isDm.value ? 'rgba(156, 114, 234, 0.28)' : 'rgba(171, 138, 246, 0.30)',
  };
}

function handleAction() {
  if (!selectedGift.value || props.busy) return;
  if (!enoughBalance.value && !props.demo) {
    emit('recharge');
    return;
  }
  emit('send');
}
</script>

<template>
  <!-- 1:1 对齐 Android QumiGiftPicker.kt（支持 Live 暗色展台 与 DM 浅色私信外观） -->
  <Teleport to="body">
    <Transition name="picker-slide">
      <div v-if="open" class="picker-backdrop" @click.self="!busy && emit('dismiss')">
        <div class="picker-panel" :class="{ dm: isDm }" role="dialog" aria-modal="true">
          <div class="picker-inner">
            <div v-if="!isDm" class="picker-header">
              <span class="picker-title">礼物</span>
              <div class="picker-header-right">
                <span v-if="demo" class="demo-chip">演示房间</span>
                <button
                  type="button"
                  class="close-btn qumi-press"
                  :disabled="busy"
                  aria-label="关闭礼物"
                  @click="emit('dismiss')"
                >
                  <X :size="20" />
                </button>
              </div>
            </div>

            <div class="category-tabs">
              <button
                v-for="cat in categories"
                :key="cat.key"
                type="button"
                class="cat-tab qumi-press"
                :class="{ active: activeCategory === cat.key }"
                @click="activeCategory = cat.key"
              >
                <span>{{ cat.label }}</span>
                <span class="cat-underline" />
              </button>
            </div>

            <div class="gift-divider" />

            <div v-if="visibleGifts.length === 0" class="gift-empty">暂无可赠送的礼物</div>
            <div v-else class="gift-grid">
              <button
                v-for="gift in visibleGifts"
                :key="gift.id"
                type="button"
                class="gift-tile qumi-press"
                :class="{ selected: gift.id === selectedId }"
                :disabled="busy"
                @click="emit('select', gift.id)"
              >
                <span
                  v-if="!isDm && tierSpec(gift).text"
                  class="tier-badge"
                  :style="{ background: tierSpec(gift).bg, color: tierSpec(gift).color }"
                >
                  {{ tierSpec(gift).text }}
                </span>

                <div
                  class="art-stage"
                  :class="{ active: gift.id === selectedId, boosted: tierSpec(gift).text !== null }"
                  :style="{ '--aura': tierSpec(gift).aura }"
                >
                  <span class="stage-radial" />
                  <span class="floor-spotlight" />
                  <GiftArtwork :gift="gift" :size="isDm ? 34 : 60" class="tile-art" />
                </div>

                <div class="gift-name">{{ gift.name }}</div>
                <div class="gift-price">{{ gift.coinPrice }} 金币</div>
              </button>
            </div>

            <div class="gift-divider" />

            <div class="picker-footer">
              <div class="balance-row">
                <span class="coin-emblem" />
                <span class="balance-text">
                  {{ demo ? '不扣金币' : `${balance ?? '--'} 金币` }}
                </span>
                <button
                  v-if="!demo"
                  type="button"
                  class="recharge-link"
                  @click="emit('recharge')"
                >
                  充值 ›
                </button>
              </div>

              <button
                type="button"
                class="send-pill qumi-press"
                :class="{ enabled: selectedGift && !busy, canSend: selectedGift && enoughBalance && !busy }"
                :disabled="!selectedGift || busy"
                @click="handleAction"
              >
                {{ sendLabel }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.picker-backdrop {
  position: fixed;
  inset: 0;
  z-index: 950;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.picker-panel {
  width: 100%;
  border-radius: 22px 22px 0 0;
  background: linear-gradient(180deg, #22232f 0%, #171820 100%);
  color: #f7f6fc;
  padding-bottom: var(--safe-bottom);
  border-top: 1px solid rgba(255, 255, 255, 0.10);
}

.picker-panel.dm {
  background: linear-gradient(180deg, #fcfaff 0%, #f5f0fc 100%);
  color: #42384f;
  border-top: 1px solid #e9e1f1;
}

.picker-inner {
  width: 100%;
  max-width: 760px;
  margin-inline: auto;
}

.picker-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 8px 0 18px;
}

.picker-title {
  font-size: 17px;
  font-weight: 700;
}

.picker-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.demo-chip {
  font-size: 11px;
  color: #9795a6;
}

.close-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #b8b6c5;
}

.category-tabs {
  display: flex;
  align-items: center;
  padding: 0 10px 4px;
  overflow-x: auto;
}

.cat-tab {
  padding: 6px 13px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  color: #9795a6;
  font-size: 14px;
  font-weight: 500;
  flex-shrink: 0;
}

.dm .cat-tab {
  color: #91809f;
  font-size: 12px;
}

.cat-tab.active {
  color: #f1cf84;
  font-weight: 700;
}

.dm .cat-tab.active {
  color: #7044d8;
}

.cat-underline {
  width: 24px;
  height: 2px;
  background: transparent;
}

.cat-tab.active .cat-underline {
  background: #f1cf84;
}

.dm .cat-tab.active .cat-underline {
  background: #7044d8;
}

.gift-divider {
  height: 1px;
  background: rgba(255, 255, 255, 0.08);
}

.dm .gift-divider {
  background: #e9e1f1;
}

.gift-empty {
  height: 256px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #9795a6;
  font-size: 14px;
}

.dm .gift-empty {
  height: 158px;
  color: #91809f;
}

.gift-grid {
  height: 256px;
  overflow-y: auto;
  padding: 10px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px 5px;
  align-content: start;
}

.dm .gift-grid {
  height: 158px;
  padding: 4px 10px;
  gap: 4px 5px;
}

@media (min-width: 600px) {
  .picker-panel:not(.dm) .gift-grid {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
}

.gift-tile {
  position: relative;
  height: 114px;
  padding: 5px 3px;
  border-radius: var(--radius-small);
  background: linear-gradient(180deg, rgba(44, 45, 61, 0.80) 0%, rgba(32, 33, 46, 0.92) 100%);
  border: 0.7px solid rgba(255, 255, 255, 0.11);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
}

.dm .gift-tile {
  height: 72px;
  padding: 2px 3px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.88) 0%, #f6f1fc 100%);
  border-color: #e9e0f5;
}

.gift-tile.selected {
  background: linear-gradient(180deg, #413756 0%, #282536 100%);
  border: 1.25px solid #f1cf84;
  box-shadow: 0 0 18px rgba(171, 138, 246, 0.22);
}

.dm .gift-tile.selected {
  background: linear-gradient(180deg, #f3ebff 0%, #e7dafd 100%);
  border: 1.25px solid #7044d8;
  box-shadow: none;
}

.art-stage {
  position: relative;
  width: 62px;
  height: 62px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.dm .art-stage {
  width: 36px;
  height: 36px;
}

.stage-radial {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: radial-gradient(circle, var(--aura) 0%, transparent 72%);
  opacity: 0.35;
  pointer-events: none;
}

.art-stage.boosted .stage-radial {
  opacity: 0.55;
}

.art-stage.active .stage-radial {
  opacity: 0.95;
}

/* 底部椭圆反光展台，对齐 QumiGiftPicker.kt drawOval */
.floor-spotlight {
  position: absolute;
  bottom: 2px;
  left: 50%;
  transform: translateX(-50%);
  width: 68%;
  height: 18%;
  border-radius: 50%;
  background: radial-gradient(ellipse at center, var(--aura) 0%, transparent 72%);
  opacity: 0.48;
  pointer-events: none;
}

.art-stage.active .floor-spotlight {
  opacity: 1;
}

.tile-art {
  position: relative;
  z-index: 1;
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

.gift-tile.selected .tile-art {
  transform: scale(1.09);
}

.tier-badge {
  position: absolute;
  top: 4px;
  right: 4px;
  z-index: 2;
  padding: 1px 4px;
  border-radius: 4px;
  font-size: 8px;
  font-weight: 700;
  line-height: 10px;
}

.gift-name {
  font-size: 12px;
  line-height: 14px;
  font-weight: 500;
  color: #f7f6fc;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dm .gift-name {
  font-size: 10px;
  color: #42384f;
}

.gift-tile.selected .gift-name {
  font-weight: 600;
}

.gift-price {
  font-size: 11px;
  line-height: 12px;
  color: #9795a6;
}

.dm .gift-price {
  font-size: 9px;
  color: #91809f;
}

.gift-tile.selected .gift-price {
  color: #f1cf84;
}

.dm .gift-tile.selected .gift-price {
  color: #7044d8;
}

.picker-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 17px;
}

.dm .picker-footer {
  padding: 4px 17px;
}

.balance-row {
  display: flex;
  align-items: center;
  gap: 5px;
}

/* 立体金属光泽金币徽章 */
.coin-emblem {
  position: relative;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: radial-gradient(circle at 36% 34%, #fff3be 0%, #f2c964 52%, #c2871e 100%);
  box-shadow: inset 0 0 0 1.6px rgba(255, 246, 214, 0.72);
  display: inline-block;
  flex-shrink: 0;
}

.coin-emblem::after {
  content: '';
  position: absolute;
  top: 26%;
  left: 28%;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.68);
}

.dm .coin-emblem {
  width: 16px;
  height: 16px;
}

.balance-text {
  font-size: 15px;
  font-weight: 600;
}

.dm .balance-text {
  font-size: 12px;
}

.recharge-link {
  margin-left: 6px;
  color: #f1cf84;
  font-size: 13px;
  font-weight: 600;
}

.dm .recharge-link {
  color: #7044d8;
  font-size: 12px;
}

.send-pill {
  padding: 9px 18px;
  border-radius: 999px;
  background: linear-gradient(90deg, #4a4855 0%, #42404d 100%);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
}

.dm .send-pill {
  padding: 5px 18px;
  background: #e5ddef;
  color: #9786ab;
}

.send-pill.canSend {
  background: linear-gradient(90deg, #b394fa 0%, #7d55e8 100%);
  border: 0.8px solid rgba(255, 255, 255, 0.25);
  color: #ffffff;
}

.dm .send-pill.canSend {
  background: linear-gradient(90deg, #8358ea 0%, #6638d2 100%);
  border: none;
}

.send-pill.enabled:not(.canSend) {
  background: linear-gradient(90deg, #5e5078 0%, #4b4161 100%);
  color: #f1cf84;
}

.dm .send-pill.enabled:not(.canSend) {
  background: #efe6fc;
  color: #7044d8;
}

.picker-slide-enter-active,
.picker-slide-leave-active {
  transition: opacity 0.2s ease;
}

.picker-slide-enter-active .picker-panel,
.picker-slide-leave-active .picker-panel {
  transition: transform 0.22s ease;
}

.picker-slide-enter-from,
.picker-slide-leave-to {
  opacity: 0;
}

.picker-slide-enter-from .picker-panel,
.picker-slide-leave-to .picker-panel {
  transform: translateY(100%);
}
</style>
