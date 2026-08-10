/* ==========================================================================
   EstoqueFácil JS - Lógica Interativa do Frontend
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  // 1. Alternar Sidebar no Mobile
  const mobileToggle = document.getElementById('mobile-toggle');
  const sidebar = document.getElementById('sidebar');

  if (mobileToggle && sidebar) {
    mobileToggle.addEventListener('click', () => {
      sidebar.classList.toggle('active');
    });
  }

  // Fecha sidebar ao clicar fora no mobile
  document.addEventListener('click', (e) => {
    if (sidebar && sidebar.classList.contains('active') && mobileToggle && !sidebar.contains(e.target) && !mobileToggle.contains(e.target)) {
      sidebar.classList.remove('active');
    }
  });

  // 2. Utilitários de Modal (Abre/Fecha)
  window.openModal = function(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('active');
    }
  }

  window.closeModal = function(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove('active');
    }
  }

  // Fecha modais ao clicar no overlay
  const overlays = document.querySelectorAll('.modal-overlay');
  overlays.forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        overlay.classList.remove('active');
      }
    });
  });

  // 3. Pré-preenchimento do Modal de Edição de Produto
  window.openEditProductModal = function(param) {
    try {
      let product;
      if (typeof param === 'string') {
        product = JSON.parse(param);
      } else if (param && typeof param === 'object' && param.nodeType === 1) {
        product = JSON.parse(param.getAttribute('data-product'));
      } else {
        product = param;
      }

      const form = document.getElementById('editProductForm');
      if (form && product) {
        form.action = `/products/edit/${product.id}`;
        document.getElementById('edit_name').value = product.name;
        document.getElementById('edit_category_id').value = product.category_id || '';
        document.getElementById('edit_cost_price').value = product.cost_price;
        document.getElementById('edit_sale_price').value = product.sale_price;
        document.getElementById('edit_stock_qty').value = product.stock_qty;
        document.getElementById('edit_min_stock').value = product.min_stock;
        openModal('editProductModal');
      }
    } catch (e) {
      console.error('Erro ao abrir modal de edição:', e);
    }
  }

  // 4. Pré-preenchimento do Modal de Movimentação Rápida
  window.openMovementModal = function(productId, productName, currentStock) {
    const title = document.getElementById('quickMovementTitle');
    const inputId = document.getElementById('quick_product_id');
    const inputStockLabel = document.getElementById('quick_current_stock_label');

    if (title && inputId) {
      title.innerText = `Registrar Movimentação: ${productName}`;
      inputId.value = productId;
      if (inputStockLabel) {
        inputStockLabel.innerText = `Estoque atual: ${currentStock} unid.`;
      }
      openModal('quickMovementModal');
    }
  }

  // 5. Filtros e Busca em Tempo Real na Tabela de Produtos (Client-Side)
  const productSearchInput = document.getElementById('productSearch');
  const categoryFilterSelect = document.getElementById('categoryFilter');
  const productTableRows = document.querySelectorAll('#productTable tbody tr');

  function filterProducts() {
    if (!productSearchInput && !categoryFilterSelect) return;

    const searchTerm = productSearchInput ? productSearchInput.value.toLowerCase() : '';
    const selectedCategory = categoryFilterSelect ? categoryFilterSelect.value : '';

    productTableRows.forEach(row => {
      const productName = row.querySelector('.product-name-cell').innerText.toLowerCase();
      const productCategory = row.getAttribute('data-category-id') || '';

      const matchesSearch = productName.includes(searchTerm);
      const matchesCategory = selectedCategory === '' || productCategory === selectedCategory;

      if (matchesSearch && matchesCategory) {
        row.style.display = '';
      } else {
        row.style.display = 'none';
      }
    });
  }

  if (productSearchInput) productSearchInput.addEventListener('input', filterProducts);
  if (categoryFilterSelect) categoryFilterSelect.addEventListener('change', filterProducts);

  // 6. Exportação de Relatórios para CSV (Client-side)
  const exportBtn = document.getElementById('btnExportCSV');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      const table = document.querySelector('.table-app');
      if (!table) return;

      let csvContent = "data:text/csv;charset=utf-8,\uFEFF"; // Adiciona BOM para UTF-8 (acentuação no Excel)
      const rows = table.querySelectorAll('tr');

      rows.forEach(row => {
        const cols = row.querySelectorAll('th, td');
        const rowData = [];
        
        cols.forEach((col, index) => {
          // Ignora a coluna de Ações na exportação se houver
          if (col.classList.contains('actions-col') || col.classList.contains('table-actions') || col.parentElement.classList.contains('actions-col')) {
            return;
          }
          
          let text = col.innerText.replace(/(\r\n|\n|\r)/gm, "").trim();
          // Trata aspas duplas no texto
          text = text.replace(/"/g, '""');
          rowData.push(`"${text}"`);
        });

        if (rowData.length > 0) {
          csvContent += rowData.join(";") + "\n";
        }
      });

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      
      const dateStr = new Date().toISOString().slice(0,10);
      link.setAttribute("download", `relatorio_estoque_${dateStr}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    });
  }

  // 7. Configuração de Gráficos (Chart.js)
  const dashboardChartCanvas = document.getElementById('dashboardChart');
  if (dashboardChartCanvas && window.dashboardData) {
    const ctx = dashboardChartCanvas.getContext('2d');
    
    // Configuração dos dados trazidos pelo backend
    const labels = window.dashboardData.labels || [];
    const entriesData = window.dashboardData.entries || [];
    const exitsData = window.dashboardData.exits || [];

    new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Entradas (Qtd)',
            data: entriesData,
            backgroundColor: '#10b981',
            borderRadius: 6,
            borderWidth: 0
          },
          {
            label: 'Saídas (Qtd)',
            data: exitsData,
            backgroundColor: '#f43f5e',
            borderRadius: 6,
            borderWidth: 0
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'top',
            labels: {
              color: '#94a3b8',
              font: {
                family: 'Inter'
              }
            }
          }
        },
        scales: {
          x: {
            grid: {
              color: 'rgba(255, 255, 255, 0.05)'
            },
            ticks: {
              color: '#94a3b8'
            }
          },
          y: {
            grid: {
              color: 'rgba(255, 255, 255, 0.05)'
            },
            ticks: {
              color: '#94a3b8',
              precision: 0
            }
          }
        }
      }
    });
  }
});
