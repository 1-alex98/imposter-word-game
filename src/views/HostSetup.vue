<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { MAX_PLAYERS, MIN_PLAYERS, validateNames, type HostErrorCode } from '@/core/host';
import { encodeState, generateSeed, type Difficulty } from '@/core/state';
import { useGameSession } from '@/composables/useGameSession';
import { hasSessionLocale, setLocale, type Locale } from '@/i18n';
import { loadLastSetup, saveLastSetup } from '@/core/lastSetup';

const { t, locale } = useI18n();
const router = useRouter();
const { reload, URL_PARAM } = useGameSession();

function emptyRows(): string[] {
  return Array.from({ length: MIN_PLAYERS }, () => '');
}

// Pre-fill from the previous game (story 6.3): usually only one or two people
// leave or join, nobody wants to type every name again.
const last = loadLastSetup();
const names = ref<string[]>(
  last ? [...last.names, ...emptyRows()].slice(0, Math.max(MIN_PLAYERS, last.names.length)) : emptyRows(),
);
// The stored language only seeds a fresh session: once the host picked a
// language in this session (e.g. then visited Impressum and came back), keep it.
const useStoredLang = !!last && !hasSessionLocale();
const lang = ref<Locale>(useStoredLang && last ? last.lang : (locale.value as Locale));
const difficulty = ref<Difficulty>(last?.difficulty ?? 'easy');
const hintsEnabled = ref<boolean>(last?.hintsEnabled ?? false);
if (useStoredLang && last && last.lang !== locale.value) setLocale(last.lang);

const canClear = computed(
  () => names.value.length > MIN_PLAYERS || names.value.some((n) => n.trim().length > 0),
);
// Suppress validation chrome until the user actually attempts to start a game;
// nothing should look "wrong" before they've done anything.
const attempted = ref<boolean>(false);

const languageOptions = computed(() => [
  { value: 'en', title: 'English' },
  { value: 'de', title: 'Deutsch' },
]);
const difficultyOptions = computed(() => [
  { value: 'easy', title: t('host.difficulties.easy') },
  { value: 'medium', title: t('host.difficulties.medium') },
]);

function onLangChange(v: Locale) {
  lang.value = v;
  setLocale(v);
}

function addRow() {
  if (names.value.length < MAX_PLAYERS) names.value.push('');
}
function removeRow(i: number) {
  if (names.value.length > MIN_PLAYERS) names.value.splice(i, 1);
}
function clearNames() {
  names.value = emptyRows();
  attempted.value = false;
}

const validation = computed(() => validateNames(names.value));
const canGenerate = computed(() => validation.value.valid);

function errorMessage(code: HostErrorCode | null): string {
  if (!code) return '';
  return t(`host.errors.${code}`);
}

function onGenerate() {
  if (!canGenerate.value) {
    attempted.value = true;
    return;
  }
  const trimmed = names.value.map((n) => n.trim()).filter((n) => n.length > 0);
  saveLastSetup({
    names: trimmed,
    lang: lang.value,
    difficulty: difficulty.value,
    hintsEnabled: hintsEnabled.value,
  });
  const seed = generateSeed();
  const payload = encodeState({
    version: __APP_VERSION__,
    names: trimmed,
    lang: lang.value,
    difficulty: difficulty.value,
    hintsEnabled: hintsEnabled.value,
    seed,
  });
  router.push({ name: 'play', query: { [URL_PARAM]: payload } }).then(() => {
    reload();
  });
}
</script>

<template>
  <v-container class="pa-2" data-test="host-setup">
    <v-row justify="center" no-gutters>
      <v-col cols="12" md="8">
        <v-card class="pa-3">
          <v-card-title class="pa-0 text-primary font-weight-bold">{{ t('host.title') }}</v-card-title>
          <v-card-text class="px-0 pt-2 pb-0">
            <div
              v-for="(_, i) in names"
              :key="i"
              class="d-flex align-center mb-1"
              :data-test="`name-row-${i}`"
            >
              <v-text-field
                v-model="names[i]"
                density="comfortable"
                hide-details="auto"
                :placeholder="t('host.namePlaceholder')"
                :error-messages="attempted ? errorMessage(validation.fieldErrors[i]) : ''"
                :data-test="`name-input-${i}`"
              />
              <v-btn
                v-if="names.length > 4"
                icon="mdi-account-remove"
                variant="text"
                size="small"
                class="ml-2"
                :aria-label="t('host.removePlayer')"
                :data-test="`name-remove-${i}`"
                @click="removeRow(i)"
              />
            </div>
            <!-- One non-wrapping row: a second line would make the host page scroll
                 on small phones (SPEC 7.1). Clear is an icon button for that reason. -->
            <div class="d-flex align-center">
              <v-btn
                v-if="names.length < 12"
                variant="text"
                prepend-icon="mdi-plus"
                data-test="add-player"
                @click="addRow"
              >
                {{ t('host.addPlayer') }}
              </v-btn>
              <v-spacer />
              <v-btn
                v-if="canClear"
                icon="mdi-account-multiple-remove"
                variant="text"
                color="secondary"
                size="small"
                :aria-label="t('host.clearNames')"
                :title="t('host.clearNames')"
                data-test="clear-names"
                @click="clearNames"
              />
            </div>
            <div
              v-if="attempted && validation.formError"
              class="text-error mt-2"
              data-test="form-error"
            >
              {{ errorMessage(validation.formError) }}
            </div>

            <v-divider class="my-3" />

            <div class="d-flex flex-wrap ga-4 align-center">
              <v-select
                :model-value="lang"
                :items="languageOptions"
                :label="t('host.language')"
                prepend-inner-icon="mdi-translate"
                density="comfortable"
                hide-details
                style="min-width: 160px"
                data-test="lang-select"
                @update:model-value="onLangChange"
              />
              <v-select
                v-model="difficulty"
                :items="difficultyOptions"
                :label="t('host.difficulty')"
                prepend-inner-icon="mdi-speedometer"
                density="comfortable"
                hide-details
                style="min-width: 160px"
                data-test="difficulty-select"
              />
              <v-switch
                v-model="hintsEnabled"
                :label="t('host.hints')"
                prepend-icon="mdi-lightbulb-on-outline"
                color="primary"
                density="comfortable"
                hide-details
                data-test="hints-switch"
              />
            </div>
          </v-card-text>
          <v-card-actions class="px-0 pt-3 pb-0">
            <v-spacer />
            <v-btn
              color="primary"
              variant="elevated"
              append-icon="mdi-link-variant"
              data-test="generate"
              @click="onGenerate"
            >
              {{ t('host.generate') }}
            </v-btn>
          </v-card-actions>
        </v-card>
        <div class="text-center mt-3">
          <router-link
            :to="{ name: 'impressum' }"
            class="text-caption text-medium-emphasis text-decoration-none"
            data-test="impressum-link"
          >
            {{ t('impressum.link') }}
          </router-link>
          <span class="text-caption text-medium-emphasis mx-2">·</span>
          <router-link
            :to="{ name: 'datenschutz' }"
            class="text-caption text-medium-emphasis text-decoration-none"
            data-test="datenschutz-link"
          >
            {{ t('datenschutz.link') }}
          </router-link>
        </div>
      </v-col>
    </v-row>
  </v-container>
</template>
