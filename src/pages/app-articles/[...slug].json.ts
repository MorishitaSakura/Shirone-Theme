import { getCollection } from "astro:content";
import type { APIContext } from "astro";
import { sanitizeMdxForFeed } from "@utils/feed";
import { isEncryptedPost } from "@utils/post-encryption";
import { getPostUrl } from "@utils/url-utils";
import { siteConfig } from "@/config";

/**
 * Public raw-Markdown article endpoint for the Android Compose reader.
 * Drafts and encrypted posts are intentionally indistinguishable from missing posts.
 */
export async function GET(context: APIContext): Promise<Response> {
	const slug = (context.params.slug ?? "").replace(/^\/+|\/+$/g, "");
	if (!slug) return new Response(null, { status: 404 });

	const entries = await getCollection("posts", ({ data }) => {
		return data.draft !== true;
	});
	const post = entries.find(
		(entry) => entry.id.replace(/\.(md|mdx|markdown)$/i, "") === slug,
	);
	if (!post || isEncryptedPost(post.data)) {
		return new Response(null, { status: 404 });
	}

	const site = context.site ?? new URL(siteConfig.site);
	const articleUrl = new URL(getPostUrl(post), site).href;
	const imageUrl = post.data.image
		? new URL(post.data.image, articleUrl).href
		: null;
	const markdown = sanitizeMdxForFeed(post.body ?? "");

	return Response.json(
		{
			schemaVersion: 1,
			slug,
			title: post.data.title,
			url: articleUrl,
			publishedAt: post.data.published.toISOString(),
			updatedAt: (post.data.updated ?? post.data.published).toISOString(),
			summary: post.data.description || "",
			imageUrl,
			category: post.data.category || "",
			tags: post.data.tags || [],
			markdown,
		},
		{
			headers: {
				"Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=86400",
			},
		},
	);
}
