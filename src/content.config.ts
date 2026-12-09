import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';
import { blogSchema } from 'starlight-blog/schema'

export const collections = {
	docs: defineCollection(
		{
			loader: docsLoader(),
			schema: docsSchema({
				extend: (context) => blogSchema(context)

					// Add custom properties to the docs frontmatter schema.
					.extend({
						eventId: z.string().optional(),
						eventType: z.enum(['jbq', 'tbq']).optional(),
						eventDates: z.string().optional(),
						eventScope: z.enum(['district', 'region', 'nation']).optional(),
						eventScopeLabel: z.string().optional(),
						eventLocation: z.string().optional(),
						eventIsLoaded: z.boolean().optional(),
						showSeasonButtons: z.boolean().optional(),
						hidePageTitle: z.boolean().optional(),
						hidePageTitleOnPrint: z.boolean().optional(),
						hideAdsOnPrint: z.boolean().optional(),
						hideFooterOnPrint: z.boolean().optional(),

						// The scripture a season covers (such as "Mark"), on its overview page, for the
						// Previous seasons page. Older overviews name it in their title instead ("2016: Acts").
						material: z.string().optional(),
					}),
			})
		})
};