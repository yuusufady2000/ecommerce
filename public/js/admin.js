let selectedProduct = null;

const openDeleteModal = (btn) => {
    selectedProduct = btn.closest('.product-card');

    if (!selectedProduct) return;

    document.getElementById('deleteModal').classList.add('active');

    document.body.style.overflow = 'hidden';
};

const closeDeleteModal = () => {
    document.getElementById('deleteModal').classList.remove('active');

    document.body.style.overflow = '';

    selectedProduct = null;
};

const deleteProduct = (btn) => {
    if (!selectedProduct) return;

    const prodId = selectedProduct.querySelector('[name="productId"]').value;
    const csrf = selectedProduct.querySelector('[name="_csrf"]').value;

    btn.disabled = true;
    btn.textContent = 'Deleting...';

    fetch('/delete-product', {
        method: 'DELETE',
        headers: {
            'csrf-token': csrf,
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/json'
        },
        body: new URLSearchParams({
            productId: prodId,
            _csrf: csrf
        })
    })
    .then(result => {
        if (!result.ok) {
            throw new Error('Product deletion failed.');
        }

        return result.json();
    })
    .then(data => {
        selectedProduct.remove();

        const remaining = document.querySelectorAll('.product-card').length;

        document.getElementById('totalProductsCount').textContent = remaining;

        document.getElementById('productCount').textContent =
            `${remaining} ${remaining === 1 ? 'Product' : 'Products'}`;

        closeDeleteModal();

        if (remaining === 0) {
            window.location.reload();
        }
    })
    .catch(err => {
        console.error(err);

        btn.disabled = false;
        btn.textContent = 'Yes, Delete';
    });
};

const closeMessageModal = () => {
    const modal = document.getElementById('messageModal');

    if (modal) {
        modal.classList.remove('active');
    }
};