import { notFound } from 'next/navigation';
import { ProductEditor } from '@/components/admin/ProductEditor';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { siteUrl } from '@/lib/site';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> };

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/.test(id)) return { title: 'Product' };
  const p = await db.product.findUnique({ where: { id }, select: { name: true } });
  return { title: p?.name ?? 'Product' };
}

export default async function EditProduct({ params, searchParams }: Props) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/.test(id)) notFound();
  const since = new Date(Date.now() - 90 * 86_400_000);
  const [product, collections, sales, rating, waiting, suppliers] = await Promise.all([
    db.product.findUnique({
      where: { id },
      include: {
        variants: { orderBy: { position: 'asc' } },
        images: { orderBy: { position: 'asc' } },
        collections: { select: { id: true } },
      },
    }),
    db.collection.findMany({ orderBy: { position: 'asc' }, select: { id: true, name: true } }),
    db.$queryRaw<{ units: number; revenue: number }[]>`
      SELECT COALESCE(SUM(i."quantity"), 0)::int AS units, COALESCE(SUM(i."price" * i."quantity"), 0)::float8 AS revenue
      FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId"
      WHERE i."productId" = ${id} AND o."createdAt" >= ${since} AND o."status" <> 'cancelled'`,
    db.review.aggregate({ where: { productId: id, status: 'published' }, _avg: { rating: true }, _count: { _all: true } }),
    db.stockAlert.count({ where: { variant: { productId: id }, notifiedAt: null } }),
    db.supplier.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
  ]);
  if (!product) notFound();
  const created = (await searchParams).created === '1';

  return (
    <ProductEditor
        notice={created ? `Product created. ${product.status === 'active' ? 'It’s live on the store.' : 'It’s saved as a draft. Set it to Active when you’re ready.'}` : undefined}
        siteHost={new URL(siteUrl()).host}
        collections={collections}
        suppliers={suppliers}
        stats={{ unitsSold: sales[0]?.units ?? 0, revenue: sales[0]?.revenue ?? 0, rating: rating._avg.rating, reviews: rating._count._all, waiting }}
        product={{
          id: product.id,
          version: product.updatedAt.toISOString(),
          name: product.name,
          slug: product.slug,
          description: product.description,
          details: product.details,
          sizeFit: product.sizeFit,
          composition: product.composition,
          care: product.care,
          price: product.price,
          compareAt: product.compareAt,
          cost: product.cost,
          status: product.status,
          gender: product.gender,
          category: product.category,
          subcategory: product.subcategory,
          sku: product.sku,
          tags: product.tags,
          badge: product.badge,
          seoTitle: product.seoTitle,
          seoDescription: product.seoDescription,
          collections: product.collections.map((c) => c.id),
          supplierId: product.supplierId,
          variants: product.variants.map((v) => ({ id: v.id, colour: v.colour, colourHex: v.colourHex, size: v.size, sku: v.sku, stock: v.stock })),
          images: product.images.map((i) => ({ url: i.url, alt: i.alt, colour: i.colour })),
        }}
      />
  );
}
