import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ExternalLink, ImageOff, Plus, Trash2 } from 'lucide-react';
import { adminDelete, adminGet, adminPost, adminPut, errorMessage } from '../lib/adminApi';
import { useApi } from '../lib/useApi';
import { formatMoney } from '../lib/format';
import { Button, Card, ConfirmDialog, ErrorState, IconButton, Input, PageHeader, Skeleton, TagInput, Textarea, Toggle, useToast } from '../ui';

const EMPTY = {
    name: '',
    brand: '',
    category: '',
    subcategory: '',
    description: '',
    price: '',
    originalPrice: '',
    stock: '',
    currency: 'USD',
    images: [''],
    colors: [],
    sizes: [],
    features: [],
    tags: [],
    specifications: [],
    featured: false,
    isNewArrival: false,
    freeShipping: false,
};

const fromProduct = (p) => ({
    ...EMPTY,
    ...p,
    price: p.price ?? '',
    originalPrice: p.originalPrice ?? '',
    stock: p.stock ?? '',
    images: p.images?.length ? p.images : [p.image || ''],
    specifications: p.specifications || [],
});

const validate = (f) => {
    const errors = {};
    if (!f.name.trim()) errors.name = 'Name is required';
    if (!f.brand.trim()) errors.brand = 'Brand is required';
    if (!f.category.trim()) errors.category = 'Category is required';
    if (!f.description.trim()) errors.description = 'Description is required';
    if (f.price === '' || Number(f.price) < 0) errors.price = 'Enter a price of 0 or more';
    if (f.originalPrice !== '' && Number(f.originalPrice) < Number(f.price)) errors.originalPrice = 'Compare-at price must be at least the price';
    if (f.stock === '' || !Number.isInteger(Number(f.stock)) || Number(f.stock) < 0) errors.stock = 'Enter a whole number of 0 or more';
    if (!f.images.some((u) => u.trim())) errors.images = 'Add at least one image URL';
    return errors;
};

const ProductForm = () => {
    const { id } = useParams();
    const isEdit = Boolean(id);
    const navigate = useNavigate();
    const toast = useToast();
    const [form, setForm] = useState(EMPTY);
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);

    const facets = useApi(() => adminGet('/products/categories'), []);
    const existing = useApi(() => (isEdit ? adminGet(`/products/${id}`) : Promise.resolve(null)), [id]);

    useEffect(() => {
        if (existing.data?.data) setForm(fromProduct(existing.data.data));
    }, [existing.data]);

    const set = (field) => (value) => setForm((f) => ({ ...f, [field]: value }));
    const onInput = (field) => (e) => set(field)(e.target.value);

    const submit = async (e) => {
        e.preventDefault();
        const found = validate(form);
        setErrors(found);
        if (Object.keys(found).length) {
            toast.error('Please fix the highlighted fields');
            return;
        }

        const images = form.images.map((u) => u.trim()).filter(Boolean);
        const payload = {
            ...form,
            price: Number(form.price),
            originalPrice: form.originalPrice === '' ? Number(form.price) : Number(form.originalPrice),
            stock: Number(form.stock),
            images,
            image: images[0],
            discountPercentage: undefined, // derived from price vs compare-at price
        };
        delete payload._id;
        delete payload.slug;

        setSaving(true);
        try {
            if (isEdit) {
                await adminPut(`/products/${id}`, payload);
                toast.success('Product saved');
            } else {
                await adminPost('/products', payload);
                toast.success('Product created');
            }
            navigate('/admin/products');
        } catch (err) {
            toast.error(errorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    const remove = async () => {
        setSaving(true);
        try {
            await adminDelete(`/products/${id}`);
            toast.success('Product deleted');
            navigate('/admin/products');
        } catch (err) {
            toast.error(errorMessage(err));
            setSaving(false);
        }
    };

    if (isEdit && existing.error) return <ErrorState message={existing.error} onRetry={existing.reload} />;
    if (isEdit && existing.loading) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-8 w-64" />
                <Skeleton className="h-96 w-full" />
            </div>
        );
    }

    const preview = form.images.find((u) => u.trim());
    const price = Number(form.price) || 0;
    const compareAt = Number(form.originalPrice) || 0;
    const discount = compareAt > price && price > 0 ? Math.round(((compareAt - price) / compareAt) * 100) : 0;

    return (
        <form onSubmit={submit} noValidate>
            <PageHeader
                back={{ to: '/admin/products', label: 'Products' }}
                title={isEdit ? form.name || 'Edit product' : 'Add product'}
                description={isEdit ? `/${existing.data?.data?.slug}` : 'Fill in the details shoppers will see.'}
                actions={
                    <>
                        {isEdit && (
                            <Button variant="ghost" icon={ExternalLink} onClick={() => window.open(`/products/${existing.data?.data?.slug}`, '_blank', 'noopener')}>
                                View in store
                            </Button>
                        )}
                        <Button variant="secondary" to="/admin/products">
                            Cancel
                        </Button>
                        <Button type="submit" loading={saving}>
                            {isEdit ? 'Save changes' : 'Create product'}
                        </Button>
                    </>
                }
            />

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
                <div className="space-y-6 xl:col-span-2">
                    <Card title="Details">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Input label="Name" value={form.name} onChange={onInput('name')} error={errors.name} className="sm:col-span-2" maxLength={160} />
                            <Input label="Brand" value={form.brand} onChange={onInput('brand')} error={errors.brand} list="brand-options" />
                            <Input label="Category" value={form.category} onChange={onInput('category')} error={errors.category} list="category-options" hint="Pick an existing category or type a new one" />
                            <Input label="Subcategory" value={form.subcategory || ''} onChange={onInput('subcategory')} className="sm:col-span-2" />
                            <Textarea label="Description" value={form.description} onChange={onInput('description')} error={errors.description} className="sm:col-span-2" />
                        </div>
                        <datalist id="brand-options">{facets.data?.brands?.map((b) => <option key={b} value={b} />)}</datalist>
                        <datalist id="category-options">{facets.data?.categories?.map((c) => <option key={c} value={c} />)}</datalist>
                    </Card>

                    <Card title="Images" description="Image URLs. The first one is the main image. Local files go in client/public/assets/products.">
                        <div className="space-y-3">
                            {form.images.map((url, i) => (
                                <div key={i} className="flex items-center gap-3">
                                    {url.trim() ? (
                                        <img src={url} alt="" className="h-12 w-12 shrink-0 rounded-lg bg-gray-100 object-cover" />
                                    ) : (
                                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-400">
                                            <ImageOff size={18} />
                                        </span>
                                    )}
                                    <input
                                        value={url}
                                        onChange={(e) => set('images')(form.images.map((u, j) => (j === i ? e.target.value : u)))}
                                        placeholder="/assets/products/my-product.jpg or https://…"
                                        aria-label={`Image ${i + 1} URL`}
                                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
                                    />
                                    {i === 0 && <span className="hidden shrink-0 text-xs font-medium text-gray-500 sm:inline">Main</span>}
                                    <IconButton icon={Trash2} label="Remove image" disabled={form.images.length === 1} onClick={() => set('images')(form.images.filter((_, j) => j !== i))} />
                                </div>
                            ))}
                            {errors.images && <p className="text-xs text-red-600">{errors.images}</p>}
                            <Button variant="secondary" size="sm" icon={Plus} onClick={() => set('images')([...form.images, ''])}>
                                Add image
                            </Button>
                        </div>
                    </Card>

                    <Card title="Variants & attributes">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <TagInput label="Colors" value={form.colors} onChange={set('colors')} />
                            <TagInput label="Sizes" value={form.sizes} onChange={set('sizes')} />
                            <TagInput label="Key features" value={form.features} onChange={set('features')} />
                            <TagInput label="Search tags" value={form.tags} onChange={set('tags')} hint="Helps the storefront search" />
                        </div>

                        <div className="mt-6">
                            <p className="mb-2 text-sm font-medium text-gray-700">Specifications</p>
                            <div className="space-y-2">
                                {form.specifications.map((spec, i) => (
                                    <div key={i} className="flex gap-2">
                                        <input
                                            value={spec.label}
                                            placeholder="Label (e.g. Material)"
                                            aria-label="Specification label"
                                            onChange={(e) => set('specifications')(form.specifications.map((s, j) => (j === i ? { ...s, label: e.target.value } : s)))}
                                            className="w-2/5 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-black focus:outline-none"
                                        />
                                        <input
                                            value={spec.value}
                                            placeholder="Value (e.g. 100% cotton)"
                                            aria-label="Specification value"
                                            onChange={(e) => set('specifications')(form.specifications.map((s, j) => (j === i ? { ...s, value: e.target.value } : s)))}
                                            className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-black focus:outline-none"
                                        />
                                        <IconButton icon={Trash2} label="Remove specification" onClick={() => set('specifications')(form.specifications.filter((_, j) => j !== i))} />
                                    </div>
                                ))}
                                <Button variant="secondary" size="sm" icon={Plus} onClick={() => set('specifications')([...form.specifications, { label: '', value: '' }])}>
                                    Add specification
                                </Button>
                            </div>
                        </div>
                    </Card>
                </div>

                <div className="space-y-6">
                    <Card title="Preview" padded={false} bodyClassName="p-4">
                        <div className="overflow-hidden rounded-xl bg-gray-100">
                            {preview ? <img src={preview} alt="" className="aspect-square w-full object-cover" /> : <div className="flex aspect-square items-center justify-center text-gray-400"><ImageOff size={28} /></div>}
                        </div>
                        <p className="mt-3 text-xs text-gray-500">{form.brand || 'Brand'}</p>
                        <p className="font-semibold text-gray-900">{form.name || 'Product name'}</p>
                        <p className="mt-1 text-sm">
                            <span className="font-semibold">{formatMoney(price, form.currency)}</span>
                            {discount > 0 && (
                                <>
                                    <span className="ml-2 text-gray-400 line-through">{formatMoney(compareAt, form.currency)}</span>
                                    <span className="ml-2 text-xs font-semibold text-emerald-700">{discount}% off</span>
                                </>
                            )}
                        </p>
                    </Card>

                    <Card title="Pricing & inventory">
                        <div className="grid grid-cols-2 gap-4">
                            <Input label="Price" type="number" min="0" step="0.01" prefix="$" value={form.price} onChange={onInput('price')} error={errors.price} />
                            <Input label="Compare-at price" type="number" min="0" step="0.01" prefix="$" value={form.originalPrice} onChange={onInput('originalPrice')} error={errors.originalPrice} hint="Shows as a sale when higher" />
                            <Input label="Stock" type="number" min="0" step="1" value={form.stock} onChange={onInput('stock')} error={errors.stock} className="col-span-2" />
                        </div>
                    </Card>

                    <Card title="Visibility">
                        <div className="space-y-4">
                            <Toggle label="Featured" description="Shown in featured spots on the storefront" checked={form.featured} onChange={set('featured')} />
                            <Toggle label="New arrival" description="Tagged as new in the shop" checked={form.isNewArrival} onChange={set('isNewArrival')} />
                            <Toggle label="Free shipping" description="Shows a free-shipping badge" checked={form.freeShipping} onChange={set('freeShipping')} />
                        </div>
                    </Card>

                    {isEdit && (
                        <Card title="Danger zone">
                            <Button variant="danger-ghost" icon={Trash2} onClick={() => setConfirmDelete(true)}>
                                Delete product
                            </Button>
                        </Card>
                    )}
                </div>
            </div>

            <ConfirmDialog
                open={confirmDelete}
                title="Delete this product?"
                message={`${form.name} will be removed from the store. Past orders keep their copy of the product details.`}
                confirmLabel="Delete"
                loading={saving}
                onConfirm={remove}
                onCancel={() => setConfirmDelete(false)}
            />
        </form>
    );
};

export default ProductForm;
