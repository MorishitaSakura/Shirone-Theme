import type { APIContext } from "astro";
import path from "node:path";
import { getSortedPosts } from "@utils/content-utils";
import { isEncryptedPost } from "@utils/post-encryption";
import { getPostUrl } from "@utils/url-utils";
import { resolveAsset } from "@utils/asset-utils";
import { siteConfig } from "@/config";

/**
 * Public, app-oriented article index.
 * Never expose drafts or password-protected posts through this endpoint.
 */
export async function GET(context: APIContext): Promise<Response> {
	const site = context.site ?? new URL(siteConfig.site);
	const posts = await getSortedPosts();
	const articles = await Promise.all(
			posts
				.filter((post) => post.data.draft !== true && !isEncryptedPost(post.data))
				.map(async (post) => {
					const articleUrl = new URL(getPostUrl(post), site).href;
					const imageBasePath = post.filePath
						? path.relative(path.resolve("src"), path.dirname(post.filePath))
						: path.join("content/posts", path.dirname(post.id));
					const imagePath = post.data.image
						? await resolveAsset(post.data.image, imageBasePath)
						: "";
					const image = imagePath ? new URL(imagePath, site).href : null;
					return {
				slug: post.id.replace(/\.(md|mdx|markdown)$/i, ""),
				title: post.data.title,
				url: articleUrl,
				publishedAt: post.data.published.toISOString(),
				updatedAt: (post.data.updated ?? post.data.published).toISOString(),
				summary: post.data.description || "",
				imageUrl: image,
				category: post.data.category || "",
				tags: post.data.tags || [],
					};
				}),
		);

	return Response.json(
		{
			schemaVersion: 1,
			generatedAt: new Date().toISOString(),
			site: site.href,
			articles,
		},
		{
			headers: {
				"Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=86400",
			},
		},
	);
}
