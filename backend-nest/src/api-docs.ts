import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

/** The fields of the requests come from the classes in `dto`, through the plugin in `nest-cli.json`. */
export function describeApi(app: INestApplication): OpenAPIObject {
	const config = new DocumentBuilder()
		.setTitle('Heartland Homes API')
		.setDescription('Accommodation booking API')
		.setVersion('1.0')
		.addBearerAuth()
		.build();
	return SwaggerModule.createDocument(app, config);
}
