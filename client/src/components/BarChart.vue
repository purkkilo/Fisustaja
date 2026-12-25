<template>
  <!-- vue-chartjs 5: the wrapper div sets the size, the canvas fills it -->
  <div :class="cssClasses" :style="containerStyles">
    <Bar
      :id="chartId"
      :options="options"
      :data="chartData"
      :dataset-id-key="datasetIdKey"
      :plugins="plugins"
      :aria-label="title"
    />
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { Bar } from "vue-chartjs";
import { useChartColors } from "@/composables/useChartColors";
import {
  Chart as ChartJS,
  Title,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
} from "chart.js";
import { t } from "../i18n";
import { formatNumber } from "@/utils/format";
import { language } from "@/utils/language";

defineOptions({ name: "BarChart" });
const props = defineProps({
  title: {
    type: String,
    default: "",
  },
  chartData: {
    type: Object,
    default: () => ({ labels: [], datasets: [] }),
  },
  chartId: {
    type: String,
    default: "bar-chart",
  },
  // the bars are weights in grams, or numbers of boats
  boats: Boolean,
  datasetIdKey: {
    type: String,
    default: "label",
  },
  width: {
    type: Number,
    default: 400,
  },
  height: {
    type: Number,
    default: 400,
  },
  cssClasses: {
    default: "",
    type: String,
  },
  styles: {
    type: Object,
    default: () => ({}),
  },
  plugins: {
    type: Array,
    default: () => [],
  },
});
ChartJS.register(
  Title,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
);

const options = ref({
  locale: language.value,
  plugins: {
    tooltip: {
      callbacks: {
        title: (context) => {
          return context[0].label;
        },
        label: (context) => {
          let sum = context.dataset.data.reduce(function (a, b) {
            return a + b;
          }, 0);
          let percentage = (context.parsed.y / sum) * 100;
          percentage = Math.round((percentage + Number.EPSILON) * 100) / 100;

          if (props.boats) {
            return `${t("total-signees")}: ${formatNumber(context.parsed.y)}`;
          }
          return `${context.dataset.label}: ${formatNumber(
            context.parsed.y / 1000,
          )} kg ( ${formatNumber(percentage)} % ${t("of-fishes")} )`;
        },
      },
    },
    // one series: the title tells what it is
    legend: { display: false },
  },
  maintainAspectRatio: false,
  responsive: true,
  scales: {
    x: {},
    y: {
      beginAtZero: true,
      ticks: {
        callback(value) {
          if (props.boats || !value) return value;
          return value < 1000 ? `${value} g` : `${value / 1000} kg`;
        },
      },
    },
  },
});

// legend and axis text follow the light/dark theme
useChartColors(options);

const containerStyles = computed(() => {
  return { position: "relative", height: `${props.height}px`, ...props.styles };
});

watch(language, (value) => (options.value.locale = value));
</script>
