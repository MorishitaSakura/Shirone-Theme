import { getCollection } from "astro:content";
import path from "node:path";
import type { APIContext } from "astro";
import { sanitizeMdxForFeed } from "@utils/feed";
import { isEncryptedPost } from "@utils/post-encryption";
import { getPostUrl } from "@utils/url-utils";
import { resolveAsset } from "@utils/asset-utils";
import { siteConfig } from "@/config";

export async function getStaticPaths() {
	const entries = await getCollection("posts", ({ data }) => data.draft !== true);
	return entries
		.filter((entry) => !isEncryptedPost(entry.data))
		.map((entry) => ({
			params: { slug: entry.id.replace(/\.(md|mdx|markdown)$/i, "") },
		}));
}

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
	const imageBasePath = post.filePath
		? path.relative(path.resolve("src"), path.dirname(post.filePath))
		: path.join("content/posts", path.dirname(post.id));
	const imagePath = post.data.image
		? await resolveAsset(post.data.image, imageBasePath)
		: "";
	const imageUrl = imagePath ? new URL(imagePath, site).href : null;
	let markdown = sanitizeMdxForFeed(post.body ?? "");
	const imageMatches = [...markdown.matchAll(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+["']([^"']*)["'])?\)/g)];
	for (const match of imageMatches) {
		const [fullMatch, alt, source, title] = match;
		if (/^(https?:|data:|\/\/)/i.test(source)) continue;
		const resolved = await resolveAsset(source, imageBasePath);
		const absolute = new URL(resolved, site).href;
		const replacement = `![${alt}](${absolute}${title ? ` "${title}"` : ""})`;
		markdown = markdown.replace(fullMatch, replacement);
	}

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
