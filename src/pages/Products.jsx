/**
 * Products.jsx - Admin Product Management Page
 *
 * CRUD management for e-commerce products:
 * - Table with search, category filter, featured filter
 * - Create / Edit modal with image URL inputs
 * - Toggle active/featured
 *
 * Follows the same patterns as Services.jsx (Card, Table, Modal, Badge, Button)
 */

import { useState, useMemo, useRef } from 'react';
import {
  useGetAllProductsQuery,
  useGetProductCategoriesQuery,
  useCreateProductMutation,
  useUpdateProductMutation,
  useUploadProductImageMutation,
} from '../services/api/productApi';
import { Card } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';
import { Button } from '../components/common/Button';
import { Input, Textarea } from '../components/common/FormElements';
import { Table } from '../components/common/Table';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { Badge } from '../components/common/Badge';
import { Dropdown, DropdownItem, DropdownTrigger } from '../components/common/Dropdown';
import { toast } from 'react-toastify';
import { Image as ImageIcon } from 'lucide-react';
import { useConfirm } from '../hooks/useConfirm';
import { usePagination } from '../hooks/usePagination';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { hasChanges } from '../utils/hasChanges';
import { listState } from '../utils/listState';
import { buildTablePagination } from '../utils/pagination';
import { StockAdjustModal } from '../components/products/StockAdjustModal';


// =====================================================
// INITIAL FORM STATE
// =====================================================
const EMPTY_FORM = {
  name: '',
  description: '',
  short_description: '',
  price: '',
  discount_price: '',
  sku: '',
  category: 'general',
  brand: '',
  image_urls: [''],
  stock_quantity: 0,
  is_active: true,
  is_featured: false,
  tags: '',
  weight: '',
  b2b_discount_price: '',
  b2b_discount_percentage: '',
};


// =====================================================
// COMPONENT
// =====================================================
const Products = () => {
  // ---- Filters ----
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [featuredFilter, setFeaturedFilter] = useState('');
  const { currentPage, onPageChange, offset, pageSize } = usePagination(
    searchQuery,
    categoryFilter,
    featuredFilter
  );

  // ---- API Hooks ----
  const query = useGetAllProductsQuery({
    category: categoryFilter || undefined,
    is_featured: featuredFilter === '' ? undefined : featuredFilter === 'true',
    search: searchQuery || undefined,
    limit: pageSize,
    offset,
  });
  const { data: productsData, tableProps } = listState(query);
  const confirm = useConfirm();
  const { data: categoriesData } = useGetProductCategoriesQuery();
  const [createProduct, { isLoading: isCreating }] = useCreateProductMutation();
  const [updateProduct, { isLoading: isUpdating }] = useUpdateProductMutation();
  const [uploadImage] = useUploadProductImageMutation();

  const products = productsData?.products || [];
  const categories = categoriesData?.categories || [];
  const tableTotal = productsData?.total ?? products.length;
  const tablePagination = buildTablePagination(currentPage, tableTotal, pageSize);

  // ---- Modal / Form State ----
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [initialForm, setInitialForm] = useState(EMPTY_FORM);
  const [pendingFiles, setPendingFiles] = useState([]);
  // Stock modal reads the live row from the list so it updates after each change.
  const [stockProductId, setStockProductId] = useState(null);
  const stockProduct = products.find((p) => p.id === stockProductId) || null;

  // ---- Helpers ----
  const isDirty = pendingFiles.length > 0 || hasChanges(form, initialForm);

  const startForm = (values, product = null) => {
    setForm(values);
    setInitialForm(values);
    setSelectedProduct(product);
    setPendingFiles([]);
  };
  const closeForm = () => {
    setIsCreateModalOpen(false);
    setIsEditModalOpen(false);
    setSelectedProduct(null);
  };

  const hasFilters = Boolean(searchQuery || categoryFilter || featuredFilter);
  const clearFilters = () => {
    setSearchQuery('');
    setCategoryFilter('');
    setFeaturedFilter('');
  };

  const updateField = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  // ---- Image upload state ----
  const fileInputRef = useRef(null);
  const [isUploading, setIsUploading] = useState(false);

  /** Handle file selection and hold in pending state */
  const handleImageSelect = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const validFiles = files.filter((file) => {
      if (!file.type.startsWith('image/')) {
        toast.error(`"${file.name}" is not an image file`);
        return false;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error(`"${file.name}" exceeds 5MB size limit`);
        return false;
      }
      return true;
    });

    if (!validFiles.length) return;

    const newPending = validFiles.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));

    setPendingFiles((prev) => [...prev, ...newPending]);

    // Reset file input so the same file can be re-selected
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removePendingFile = (index) => {
    setPendingFiles((prev) => {
      const newFiles = [...prev];
      URL.revokeObjectURL(newFiles[index].previewUrl);
      newFiles.splice(index, 1);
      return newFiles;
    });
  };

  /** Remove an uploaded image URL */
  const removeImageUrl = (index) => {
    setForm((prev) => {
      const urls = prev.image_urls.filter((_, i) => i !== index);
      return { ...prev, image_urls: urls };
    });
  };

  /**
   * Build payload from form state. Stock is only sent on create (opening
   * stock); after that it changes through the Stock modal so every change is
   * recorded in the ledger and a sale mid-edit is never overwritten.
   */
  const buildPayload = ({ includeStock = false, clearBlanks = false } = {}) => {
    const payload = {
      name: form.name.trim(),
      category: form.category.trim() || 'general',
      price: parseFloat(form.price),
      ...(includeStock && { stock_quantity: parseInt(form.stock_quantity, 10) || 0 }),
      is_active: form.is_active,
      is_featured: form.is_featured,
      image_urls: form.image_urls.filter((u) => u.trim() !== ''),
    };

    // Create leaves a blank field out; edit sends null, which clears it.
    const setOptional = (field, value) => {
      if (value !== null) payload[field] = value;
      else if (clearBlanks) payload[field] = null;
    };
    const text = (value) => value.trim() || null;
    const number = (value) => (value === '' || value === null ? null : parseFloat(value));
    const tags = form.tags.split(',').map((t) => t.trim()).filter(Boolean);

    setOptional('description', text(form.description));
    setOptional('short_description', text(form.short_description));
    setOptional('discount_price', number(form.discount_price));
    setOptional('sku', text(form.sku));
    setOptional('brand', text(form.brand));
    setOptional('weight', text(form.weight));
    setOptional('tags', tags.length ? tags : null);
    setOptional('b2b_discount_price', number(form.b2b_discount_price));
    setOptional('b2b_discount_percentage', number(form.b2b_discount_percentage));

    return payload;
  };

  // ---- Validation ----
  const formErrors = useMemo(() => {
    const errs = {};
    if (!form.name.trim()) errs.name = 'Name is required';
    if (!form.price || parseFloat(form.price) <= 0) errs.price = 'Price must be greater than 0';
    if (
      form.discount_price !== '' &&
      form.discount_price !== null &&
      parseFloat(form.discount_price) >= parseFloat(form.price)
    ) {
      errs.discount_price = 'Discount price must be less than original price';
    }
    return errs;
  }, [form.name, form.price, form.discount_price]);

  const isFormValid = Object.keys(formErrors).length === 0 && form.name.trim() && form.price;


  // =====================================================
  // HANDLERS
  // =====================================================

  const uploadPendingFiles = async () => {
    if (!pendingFiles.length) return [];
    
    setIsUploading(true);
    const uploadedUrls = [];
    
    for (const { file } of pendingFiles) {
      try {
        const result = await uploadImage(file).unwrap();
        if (result?.url) {
          uploadedUrls.push(result.url);
        }
      } catch (err) {
        toast.error(`Failed to upload "${file.name}"`);
        throw err;
      }
    }
    
    setIsUploading(false);
    return uploadedUrls;
  };

  const handleCreate = async () => {
    if (!isFormValid) return;
    try {
      const newUrls = await uploadPendingFiles();
      const payload = buildPayload({ includeStock: true });
      payload.image_urls = [...payload.image_urls, ...newUrls];

      await createProduct(payload).unwrap();
      toast.success('Product created successfully');
      closeForm();
    } catch (error) {
      setIsUploading(false);
      toast.error(getApiErrorMessage(error, 'Failed to create product'));
    }
  };

  const handleOpenEdit = (product) => {
    startForm({
      name: product.name || '',
      description: product.description || '',
      short_description: product.short_description || '',
      price: product.price ?? '',
      discount_price: product.discount_price ?? '',
      sku: product.sku || '',
      category: product.category || 'general',
      brand: product.brand || '',
      image_urls: product.image_urls?.length ? [...product.image_urls] : [''],
      stock_quantity: product.stock_quantity ?? 0,
      is_active: product.is_active ?? true,
      is_featured: product.is_featured ?? false,
      tags: (product.tags || []).join(', '),
      weight: product.weight || '',
      b2b_discount_price: product.b2b_discount_price ?? '',
      b2b_discount_percentage: product.b2b_discount_percentage ?? '',
    }, product);
    setIsEditModalOpen(true);
  };

  const handleUpdate = async () => {
    if (!isFormValid || !selectedProduct) return;
    if (selectedProduct.is_active && !form.is_active && !(await confirmDeactivate(selectedProduct.name))) return;
    try {
      const newUrls = await uploadPendingFiles();
      const payload = buildPayload({ clearBlanks: true });
      payload.image_urls = [...payload.image_urls, ...newUrls];

      await updateProduct({
        productId: selectedProduct.id,
        data: payload,
      }).unwrap();
      toast.success('Product updated successfully');
      closeForm();
    } catch (error) {
      setIsUploading(false);
      toast.error(getApiErrorMessage(error, 'Failed to update product'));
    }
  };

  const confirmDeactivate = (name) =>
    confirm({
      title: `Deactivate ${name}?`,
      message: `${name} will be removed from sale. You can turn it back on later.`,
      confirmLabel: 'Deactivate product',
      tone: 'danger',
    });

  const handleToggleActive = async (product) => {
    if (product.is_active && !(await confirmDeactivate(product.name))) return;
    try {
      await updateProduct({
        productId: product.id,
        data: { is_active: !product.is_active },
      }).unwrap();
      toast.success(product.is_active ? 'Product deactivated' : 'Product activated');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to change the product status'));
    }
  };

  const handleToggleFeatured = async (product) => {
    try {
      await updateProduct({
        productId: product.id,
        data: { is_featured: !product.is_featured },
      }).unwrap();
      toast.success(product.is_featured ? 'Removed from featured' : 'Added to featured');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to change the featured status'));
    }
  };

  // =====================================================
  // TABLE COLUMNS
  // =====================================================

  const columns = [
    {
      header: 'Product',
      mobile: 'title',
      maxWidth: 'clamp(12rem, 20vw, 26rem)',
      title: (row) => [row.name, row.brand, row.sku && `SKU ${row.sku}`].filter(Boolean).join(', '),
      cell: (row) => (
        <div className="flex items-center gap-3">
          {row.image_urls?.[0] ? (
            <img src={row.image_urls[0]} alt="" className="h-12 w-12 shrink-0 rounded-lg border object-cover" />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-400">
              <ImageIcon className="h-6 w-6" aria-hidden />
            </div>
          )}
          <div className="min-w-0">
            <div className="font-medium text-gray-900">{row.name}</div>
            {row.brand && <div className="text-xs text-gray-500 mt-0.5">{row.brand}</div>}
            {row.sku && <div className="text-xs text-gray-500 mt-0.5">SKU: {row.sku}</div>}
          </div>
        </div>
      ),
    },
    {
      header: 'Status',
      cell: (row) => (
        <div className="flex flex-col items-start gap-1 max-lg:flex-row max-lg:flex-wrap">
          <Badge variant={row.is_active ? 'success' : 'warning'}>{row.is_active ? 'Active' : 'Inactive'}</Badge>
          {row.is_featured && <Badge variant="info">Featured</Badge>}
        </div>
      ),
    },
    {
      header: 'Price',
      cell: (row) => (
        <div>
          {row.discount_price != null ? (
            <>
              <div className="font-semibold text-green-700">₹{Number(row.discount_price).toFixed(2)}</div>
              <div className="text-xs text-gray-400 line-through">₹{Number(row.price).toFixed(2)}</div>
              {row.discount_percentage != null && (
                <span className="text-xs text-green-600 font-medium">{Number(row.discount_percentage).toFixed(0)}% off</span>
              )}
            </>
          ) : (
            <div className="font-semibold text-gray-900">₹{Number(row.price).toFixed(2)}</div>
          )}
          {row.b2b_discount_price != null && (
            <div className="mt-1 flex items-center gap-1">
              <span className="text-[10px] font-bold bg-blue-50 text-blue-600 px-1 rounded border border-blue-100">B2B</span>
              <span className="text-xs font-bold text-blue-700">₹{Number(row.b2b_discount_price).toFixed(2)}</span>
            </div>
          )}
        </div>
      ),
    },
    {
      header: 'Category',
      cell: (row) => <Badge variant="info">{row.category}</Badge>,
    },
    {
      header: 'Stock',
      cell: (row) => (
        <span
          className={`font-medium ${row.stock_quantity <= 0 ? 'text-red-600' : row.stock_quantity <= 5 ? 'text-amber-600' : 'text-gray-700'}`}
        >
          {row.stock_quantity}
        </span>
      ),
    },
    {
      header: 'Actions',
      mobile: 'actions',
      cell: (row) => (
        <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => handleOpenEdit(row)}>Edit</Button>
        <Button size="sm" variant="outline" onClick={() => setStockProductId(row.id)}>Stock</Button>
        <Dropdown trigger={<DropdownTrigger label={`Actions for ${row.name}`} />}>
          <DropdownItem
            label={row.is_active ? 'Deactivate' : 'Activate'}
            variant={row.is_active ? 'warning' : 'success'}
            onClick={() => handleToggleActive(row)}
          />
          <DropdownItem
            label={row.is_featured ? '★ Unfeature' : '☆ Feature'}
            variant={row.is_featured ? 'default' : 'primary'}
            onClick={() => handleToggleFeatured(row)}
          />
        </Dropdown>
        </div>
      ),
    },
  ];


  // =====================================================
  // PRODUCT FORM JSX (plain variable, NOT a component)
  // Using a variable instead of a function component prevents
  // React from unmounting/remounting the form on every keystroke.
  // =====================================================

  const productFormJSX = (
    <div className="space-y-4">
      {/* Name */}
      <Input
        label="Product Name *"
        value={form.name}
        onChange={(e) => updateField('name', e.target.value)}
        placeholder="e.g., Premium Hair Serum"
        required
      />
      {formErrors.name && <p className="text-red-500 text-xs -mt-3">{formErrors.name}</p>}

      {/* Short Description */}
      <Input
        label="Short Description"
        value={form.short_description}
        onChange={(e) => updateField('short_description', e.target.value)}
        placeholder="Brief tagline for product cards (max 300 chars)"
      />

      {/* Description */}
      <Textarea
        label="Full Description"
        value={form.description}
        onChange={(e) => updateField('description', e.target.value)}
        placeholder="Detailed product description..."
        rows={3}
      />

      {/* Price / Discount */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Input
            label="Price (₹) *"
            type="number"
            min="0"
            step="0.01"
            value={form.price}
            onChange={(e) => updateField('price', e.target.value)}
            placeholder="499.00"
            required
          />
          {formErrors.price && <p className="text-red-500 text-xs mt-1">{formErrors.price}</p>}
        </div>
        <div>
          <Input
            label="Discount Price (₹)"
            type="number"
            min="0"
            step="0.01"
            value={form.discount_price}
            onChange={(e) => updateField('discount_price', e.target.value)}
            placeholder="399.00"
          />
          {formErrors.discount_price && <p className="text-red-500 text-xs mt-1">{formErrors.discount_price}</p>}
        </div>
      </div>
      
      {/* B2B Price */}
      <div className="pt-2 border-t border-gray-100">
        <Input
          label="B2B / Wholesale Price (₹)"
          type="number"
          min="0"
          step="0.01"
          value={form.b2b_discount_price}
          onChange={(e) => updateField('b2b_discount_price', e.target.value)}
          placeholder="299.00"
          help="Special price shown to Vendors and Regular Buyers"
        />
      </div>

      {/* Category / Brand */}
      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Category"
          value={form.category}
          onChange={(e) => updateField('category', e.target.value)}
          placeholder="hair-care, skin-care, tools..."
        />
        <Input
          label="Brand"
          value={form.brand}
          onChange={(e) => updateField('brand', e.target.value)}
          placeholder="e.g., L'Oréal, Dove"
        />
      </div>

      {/* SKU / Weight / Stock */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
        <Input
          label="SKU"
          value={form.sku}
          onChange={(e) => updateField('sku', e.target.value)}
          placeholder="LUB-HS-250"
        />
        <Input
          label="Weight / Volume"
          value={form.weight}
          onChange={(e) => updateField('weight', e.target.value)}
          placeholder="250ml, 100g"
        />
        {selectedProduct ? (
          <div>
            <span className="block text-sm font-medium text-gray-700 mb-1">Stock Qty</span>
            <div className="flex items-center gap-2 py-2">
              <span className="font-medium text-gray-900">
                {(products.find((p) => p.id === selectedProduct.id) || selectedProduct).stock_quantity ?? 0}
              </span>
              <button
                type="button"
                onClick={() => setStockProductId(selectedProduct.id)}
                className="min-h-9 px-2 text-xs font-medium text-orange-600 hover:text-orange-700 underline"
              >
                Adjust
              </button>
            </div>
          </div>
        ) : (
          <Input
            label="Opening Stock"
            type="number"
            min="0"
            value={form.stock_quantity}
            onChange={(e) => updateField('stock_quantity', e.target.value)}
          />
        )}
      </div>

      {/* Product Images */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Product Images</label>

        {/* Uploaded thumbnails */}
        {(form.image_urls.filter((u) => u.trim() !== '').length > 0 || pendingFiles.length > 0) && (
          <div className="flex flex-wrap gap-3 mb-3">
            {form.image_urls.filter((u) => u.trim() !== '').map((url, index) => (
              <div key={url + index} className="relative group w-20 h-20 rounded-lg border overflow-hidden flex-shrink-0">
                <img
                  src={url}
                  alt={`Product ${index + 1}`}
                  className="w-full h-full object-cover"
                  onError={(e) => { e.target.src = 'data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22%23ccc%22><path d=%22M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z%22/></svg>'; }}
                />
                <button
                  type="button"
                  onClick={() => removeImageUrl(index)}
                  className="absolute top-0 right-0 bg-red-500 text-white rounded-bl-md p-0.5 max-lg:h-8 max-lg:w-8 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100 transition-opacity text-xs leading-none"
                  title="Remove image"
                >
                  ✕
                </button>
                {index === 0 && (
                  <span className="absolute bottom-0 left-0 right-0 bg-black/50 text-white text-[10px] text-center py-0.5">
                    Primary
                  </span>
                )}
              </div>
            ))}

            {/* Pending previews */}
            {pendingFiles.map((pf, index) => (
              <div key={pf.previewUrl + index} className="relative group w-20 h-20 rounded-lg border-2 border-orange-300 overflow-hidden flex-shrink-0">
                <img
                  src={pf.previewUrl}
                  alt={`Pending ${index + 1}`}
                  className="w-full h-full object-cover opacity-75"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/20 pointer-events-none">
                  <span className="text-white text-[10px] font-bold">Pending</span>
                </div>
                <button
                  type="button"
                  onClick={() => removePendingFile(index)}
                  className="absolute top-0 right-0 bg-red-500 text-white rounded-bl-md p-0.5 max-lg:h-8 max-lg:w-8 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100 transition-opacity text-xs leading-none z-10"
                  title="Remove pending image"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Upload button */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={handleImageSelect}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="inline-flex min-h-11 items-center gap-2 px-4 py-2 border-2 border-dashed border-gray-300 rounded-lg text-sm text-gray-600 hover:border-orange-400 hover:text-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isUploading ? (
            <>
              <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" className="opacity-25" />
                <path fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" className="opacity-75" />
              </svg>
              Uploading...
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              {form.image_urls.filter((u) => u.trim() !== '').length > 0 ? 'Add more images' : 'Select images'}
            </>
          )}
        </button>
        <p className="mt-1 text-xs text-gray-500">JPG, PNG, or WebP • Max 5MB each • First image is the primary</p>
      </div>

      {/* Tags */}
      <Input
        label="Tags (comma-separated)"
        value={form.tags}
        onChange={(e) => updateField('tags', e.target.value)}
        placeholder="bestseller, organic, salon-use"
      />

      {/* Toggles */}
      <div className="flex flex-wrap gap-x-6 gap-y-3 pt-1">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={form.is_active}
            onChange={(e) => updateField('is_active', e.target.checked)}
            className="h-4 w-4 text-orange-600 focus:ring-orange-500 border-gray-300 rounded"
          />
          <span className="text-sm font-medium text-gray-700">Active</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={form.is_featured}
            onChange={(e) => updateField('is_featured', e.target.checked)}
            className="h-4 w-4 text-orange-600 focus:ring-orange-500 border-gray-300 rounded"
          />
          <span className="text-sm font-medium text-gray-700">Featured (show in carousel)</span>
        </label>
      </div>
    </div>
  );


  // =====================================================
  // RENDER
  // =====================================================

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader
        title="Products"
        subtitle={`Manage your product catalog${productsData ? ` (${tableTotal} product${tableTotal !== 1 ? 's' : ''})` : ''}`}
        actions={
          <Button variant="primary" onClick={() => { startForm(EMPTY_FORM); setIsCreateModalOpen(true); }}>
            + Add Product
          </Button>
        }
      />

      {/* Filters */}
      <Card>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 lg:gap-y-3 lg:p-4">
          {/* Search */}
          <div className="relative w-full lg:w-64 shrink-0">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" />
            </svg>
            <input
              type="text"
              placeholder="Search products..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-md border border-gray-300 pl-9 pr-3 py-2 text-sm focus:border-orange-500 focus:ring-1 focus:ring-orange-500 outline-none"
            />
          </div>

          <div className="hidden lg:block w-px self-stretch bg-gray-200" />

          {/* Featured chips */}
          <div className="chip-row max-lg:w-full" data-scroll-x>
            <span className="text-xs font-medium text-gray-500">Show</span>
            {[
              { label: 'All Products', value: '' },
              { label: 'Featured', value: 'true' },
              { label: 'Non-Featured', value: 'false' },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFeaturedFilter(opt.value)}
                className={`px-3 py-1.5 max-lg:min-h-9 rounded-full text-xs font-medium border whitespace-nowrap transition-colors ${
                  featuredFilter === opt.value
                    ? 'bg-orange-500 text-white border-orange-500'
                    : 'bg-white text-gray-600 border-gray-300 hover:border-orange-400 hover:text-orange-600'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {categories.length > 0 && <div className="hidden lg:block w-px self-stretch bg-gray-200" />}

          {/* Category chips */}
          {categories.length > 0 && (
            <div className="chip-row max-lg:w-full" data-scroll-x>
              <span className="text-xs font-medium text-gray-500">Category</span>
              <button
                type="button"
                onClick={() => setCategoryFilter('')}
                className={`px-3 py-1.5 max-lg:min-h-9 rounded-full text-xs font-medium border whitespace-nowrap transition-colors ${
                  categoryFilter === ''
                    ? 'bg-gray-900 text-white border-gray-900'
                    : 'bg-white text-gray-600 border-gray-300 hover:border-gray-400'
                }`}
              >
                All
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 max-lg:min-h-9 rounded-full text-xs font-medium border capitalize whitespace-nowrap transition-colors ${
                    categoryFilter === cat
                      ? 'bg-gray-900 text-white border-gray-900'
                      : 'bg-white text-gray-600 border-gray-300 hover:border-gray-400'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {/* Clear filters */}
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="ml-auto max-lg:min-h-9 text-xs font-medium text-orange-600 hover:text-orange-700 underline whitespace-nowrap"
            >
              Clear all filters
            </button>
          )}
        </div>
      </Card>

      {/* Table */}
      <Card flush>
        <Table
          columns={columns}
          {...tableProps}
          data={products}
          emptyText={hasFilters ? 'No products match your filters' : 'No products yet. Use "Add Product" to create one.'}
          onClearFilters={hasFilters ? clearFilters : undefined}
          pagination={tablePagination}
          onPageChange={onPageChange}
        />
      </Card>

      {/* Create Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={closeForm}
        isDirty={isDirty}
        isBusy={isCreating || isUploading}
        title="Add New Product"
        size="lg"
        footer={
          <div className="form-actions">
            <ModalCloseButton />
            <Button variant="primary" onClick={handleCreate} disabled={!isFormValid || isCreating || isUploading}>
              {isUploading ? 'Uploading...' : isCreating ? 'Creating...' : 'Create Product'}
            </Button>
          </div>
        }
      >
        {productFormJSX}
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={closeForm}
        isDirty={isDirty}
        isBusy={isUpdating || isUploading}
        title={`Edit: ${selectedProduct?.name || 'Product'}`}
        size="lg"
        footer={
          <div className="form-actions">
            <ModalCloseButton />
            <Button variant="primary" onClick={handleUpdate} disabled={!isFormValid || isUpdating || isUploading}>
              {isUploading ? 'Uploading...' : isUpdating ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        }
      >
        {productFormJSX}
      </Modal>

      <StockAdjustModal
        product={stockProduct}
        isOpen={Boolean(stockProduct)}
        onClose={() => setStockProductId(null)}
      />
    </div>
  );
};

export default Products;
