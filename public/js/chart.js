/**
 * chart.js
 * -----------------------------------------------------------
 * แสดงกราฟย้อนหลังของอัตราแลกเปลี่ยน โดยใช้ไลบรารี Chart.js (โหลดจาก CDN)
 * -----------------------------------------------------------
 */

const HistoryChart = {
  chartInstance: null,

  init() {
    this.currencySelect = document.getElementById('chartCurrency');
    this.daysSelect = document.getElementById('chartDays');
    this.canvas = document.getElementById('historyChart');

    this.currencySelect.addEventListener('change', () => this.load());
    this.daysSelect.addEventListener('change', () => this.load());
  },

  populateCurrencySelect(currencyCodes) {
    this.currencySelect.innerHTML = currencyCodes
      .map((code) => `<option value="${code}">${code}</option>`)
      .join('');
  },

  async load() {
    const currency = this.currencySelect.value;
    const days = this.daysSelect.value;
    if (!currency) return;

    try {
      const { history } = await CurrencyAPI.getHistory(currency, days);
      this.render(currency, history);
    } catch (err) {
      console.error('โหลดข้อมูลกราฟไม่สำเร็จ:', err);
    }
  },

  render(currency, history) {
    const labels = history.map((h) => h.period);
    const data = history.map((h) => parseFloat(h.mid_rate));

    // ถ้ามีกราฟเก่าอยู่แล้ว ให้ทำลายก่อนสร้างใหม่ (ป้องกันกราฟซ้อนกัน)
    if (this.chartInstance) {
      this.chartInstance.destroy();
    }

    this.chartInstance = new Chart(this.canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: `THB / ${currency}`,
            data,
            borderColor: '#10b981',
            backgroundColor: 'rgba(16, 185, 129, 0.08)',
            borderWidth: 1.5,
            tension: 0.3,
            fill: true,
            pointRadius: 0,
            pointHoverRadius: 4,
            pointHoverBackgroundColor: '#10b981',
            pointHoverBorderColor: '#0b0d0f',
            pointHoverBorderWidth: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: 'index' },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1a1d20',
            titleColor: '#e8eaed',
            bodyColor: '#10b981',
            borderColor: '#25282b',
            borderWidth: 1,
            padding: 10,
            displayColors: false,
            bodyFont: { weight: '600', size: 13 }
          }
        },
        scales: {
          x: {
            ticks: { color: '#4e5359', maxTicksLimit: 8, font: { size: 10 } },
            grid: { color: '#1a1d20', drawBorder: false },
            border: { display: false }
          },
          y: {
            ticks: {
              color: '#7c8188',
              font: { size: 10 },
              callback: (v) => v.toFixed(2)
            },
            grid: { color: '#1a1d20', drawBorder: false },
            border: { display: false }
          }
        }
      }
    });
  }
};
