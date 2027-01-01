-- Photos, descriptions and new amenities of the listings of the demo: the same as in the seed.
-- Only what is still empty or still old is changed, so a second run changes nothing.
-- A listing of a person may have the same name: it has no "demoKind" and stays as it is.
-- Prisma runs every statement on its own, so the transaction has to be written here
BEGIN;

-- As in the migration of the listings: longer than any transaction of the API
SET LOCAL lock_timeout = '10s';
-- The daily restore of the demo locks the same rows in another order: the two could block
-- each other, and PostgreSQL would stop one. Changes of listings wait for this transaction, reading does not
LOCK TABLE "accommodations" IN EXCLUSIVE MODE;

WITH "demo" ("name", "description", "descriptionUk", "images", "amenities", "oldCover", "newCover") AS (
	VALUES
		('Cozy Apartment on Khreshchatyk',
			'A two-bedroom apartment on Khreshchatyk Street in Kyiv, 55 m², for up to four guests. It has a kitchen, a washing machine and air conditioning. There is an air-raid shelter.',
			'Квартира з двома спальнями на Хрещатику в Києві, 55 м², до чотирьох гостей. Є кухня, пральна машина й кондиціонер. Є укриття.',
			ARRAY[
				'https://images.unsplash.com/photo-1630699375019-c334927264df?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MXx8YXBhcnRtZW50JTIwYmVkcm9vbXxlbnwxfDB8fHwxNzk4NzQxMjg0fDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1723810389040-44aee5338fb9?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8M3x8c21hbGwlMjBhcGFydG1lbnQlMjBraXRjaGVufGVufDF8MHx8fDE3OTg3NDEyODZ8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1626806819282-2c1dc01a5e0c?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MXx8d2FzaGluZyUyMG1hY2hpbmUlMjBsYXVuZHJ5JTIwcm9vbXxlbnwxfDB8fHwxNzk4NzQxMjY5fDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1668911094844-527491335108?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8M3x8YXBhcnRtZW50JTIwYmF0aHJvb218ZW58MXwwfHx8MTc5ODc0MTI4OHww&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Shelter']::TEXT[],
			NULL,
			NULL),
		('Royal Palace Hotel',
			'A 40 m² hotel room for two on Velyka Vasylkivska Street in Kyiv. Guests can use the pool, the spa and the gym, eat in the restaurant or order room service. The hotel has an air-raid shelter and a generator.',
			'Номер для двох гостей, 40 м², на вулиці Великій Васильківській у Києві. Для гостей є басейн, спа, спортзал, ресторан і обслуговування в номері. У готелі є укриття й генератор.',
			ARRAY[
				'https://images.unsplash.com/photo-1618773928121-c32242e63f39?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MXx8aG90ZWwlMjByb29tJTIwYmVkfGVufDF8MHx8fDE3OTg3NDEyOTB8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1711714956204-e1d84e4d8879?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Mnx8aW5kb29yJTIwaG90ZWwlMjBwb29sfGVufDF8MHx8fDE3OTg3NDEyNTF8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1798438009666-b93abf813a11?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTl8fHNwYSUyMG1hc3NhZ2UlMjByb29tfGVufDF8MHx8fDE3OTg3NDEyNTV8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1695094411862-0e047fbddcb1?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8NXx8aG90ZWwlMjByZXN0YXVyYW50JTIwaW50ZXJpb3J8ZW58MXwwfHx8MTc5ODc0MTI5NHww&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Shelter', 'Generator']::TEXT[],
			'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800',
			'https://images.unsplash.com/photo-1672055290450-0fbc026c5b21?w=800&h=533&fit=crop&crop=focalpoint&fp-x=.5&fp-y=.40'),
		('Family House in Obolon',
			'A 120 m² house in Obolon, Kyiv, with four bedrooms for up to eight guests. It has a kitchen, a garden with a barbecue and a parking space. A generator helps when the power is off.',
			'Будинок площею 120 м² на Оболоні в Києві: чотири спальні, до восьми гостей. Є кухня, сад із мангалом і місце для авто. На випадок відключень є генератор.',
			ARRAY[
				'https://images.unsplash.com/photo-1554995207-c18c203602cb?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MXx8aG91c2UlMjBsaXZpbmclMjByb29tJTIwc29mYXxlbnwxfDB8fHwxNzk4NzQxMzA4fDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1560185008-37a6ea85a4d4?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Mnx8aG91c2UlMjBraXRjaGVuJTIwaW50ZXJpb3J8ZW58MXwwfHx8MTc5ODc0MTMwNnww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1711098256574-7b497260cdc9?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Nnx8aG91c2UlMjBnYXJkZW4lMjB0ZXJyYWNlfGVufDF8MHx8fDE3OTg3NDEzMTB8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1720532181565-47a80ab06eb0?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8NHx8YmFja3lhcmQlMjBiYXJiZWN1ZSUyMGdyaWxsfGVufDF8MHx8fDE3OTg3NDEzMTJ8MA&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Generator']::TEXT[],
			'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800',
			'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/Stone_house_with_dormers_and_a_flower_garden_on_the_%C3%8Ele_d%27Orl%C3%A9ans.jpg/960px-Stone_house_with_dormers_and_a_flower_garden_on_the_%C3%8Ele_d%27Orl%C3%A9ans.jpg'),
		('Podil Hostel',
			'A simple 20 m² room for two in a hostel on Sahaidachnoho Street in Podil, Kyiv. Guests share the kitchen and the laundry. There is Wi-Fi and an air-raid shelter.',
			'Проста кімната на двох, 20 м², у хостелі на вулиці Сагайдачного на Подолі в Києві. Кухня й пральня спільні. Є Wi-Fi й укриття.',
			ARRAY[
				'https://images.unsplash.com/photo-1787784543094-38d1ad52db3a?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8M3x8aG9zdGVsJTIwYnVuayUyMGJlZHN8ZW58MXwwfHx8MTc5ODc0MTMwMHww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1752491027824-e9006cd14046?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8NHx8aG9zdGVsJTIwY29tbW9uJTIwcm9vbXxlbnwxfDB8fHwxNzk4NzQxMzAyfDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1605635544350-5796fb1622d1?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTl8fGNvbW11bmFsJTIwa2l0Y2hlbiUyMGxvbmclMjB0YWJsZXxlbnwxfDB8fHwxNzk4NzQzNjg0fDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1646592474094-342fbc28736c?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8M3x8c21hbGwlMjBsYXVuZHJ5JTIwcm9vbSUyMGhvbWV8ZW58MXwwfHx8MTc5ODc0MzY3Nnww&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Shelter']::TEXT[],
			NULL,
			NULL),
		('Riverside Loft',
			'A 45 m² one-bedroom loft for two in Kyiv. The balcony overlooks the Dnipro. There is a full kitchen.',
			'Лофт у Києві, 45 м², для двох гостей. Є одна спальня й кухня. З балкона видно Дніпро.',
			ARRAY[
				'https://images.unsplash.com/photo-1793986662493-d1fbf77c4863?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Mnx8YnJpZ2h0JTIwbGl2aW5nJTIwcm9vbSUyMGxha2UlMjB2aWV3fGVufDF8MHx8fDE3OTg3NDM3MjF8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1610677420570-366cba5fbdbc?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Mjd8fGxvZnQlMjBhcGFydG1lbnQlMjBicmlja3xlbnwxfDB8fHwxNzk4NzQxMzE0fDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1494203484021-3c454daf695d?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTR8fGxvZnQlMjBhcGFydG1lbnQlMjBicmlja3xlbnwxfDB8fHwxNzk4NzQxMzE0fDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1722942115826-13208bc3f8c5?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8NHx8c21hbGwlMjBhcGFydG1lbnQlMjBraXRjaGVufGVufDF8MHx8fDE3OTg3NDEyODZ8MA&ixlib=rb-4.1.0&w=800'
			],
			ARRAY[]::TEXT[],
			NULL,
			NULL),
		('Studio near Golden Gate',
			'A 30 m² studio for two on Zolotovoritska Street in the center of Kyiv. It has a kitchen, Wi-Fi and air conditioning. There is an air-raid shelter.',
			'Студія для двох гостей, 30 м², на вулиці Золотоворітській у центрі Києва. Є кухня, Wi-Fi й кондиціонер. Є укриття.',
			ARRAY[
				'https://images.unsplash.com/photo-1702014857653-dcea938d51f0?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTV8fGFwYXJ0bWVudCUyMGJlZHJvb218ZW58MXwwfHx8MTc5ODc0MTI4NHww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1677100091551-748c921e6609?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTZ8fGFwYXJ0bWVudCUyMGxpdmluZyUyMHJvb218ZW58MXwwfHx8MTc5ODc0MTI4Mnww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1702014861736-d62834317c5e?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTN8fGFwYXJ0bWVudCUyMGJlZHJvb218ZW58MXwwfHx8MTc5ODc0MTI4NHww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1702014859028-c773f15029db?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MXx8YXBhcnRtZW50JTIwYmF0aHJvb218ZW58MXwwfHx8MTc5ODc0MTI4OHww&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Shelter']::TEXT[],
			NULL,
			NULL),
		('Pechersk Penthouse',
			'A 95 m² penthouse in Pechersk, Kyiv, with three bedrooms for up to six guests. The terrace has a panoramic view. There is a kitchen, a gym, a parking space and an air-raid shelter.',
			'Пентхаус площею 95 м² на Печерську в Києві: три спальні, до шести гостей. З тераси відкривається панорамний краєвид. Є кухня, спортзал, місце для авто й укриття.',
			ARRAY[
				'https://images.unsplash.com/photo-1784878654582-a5836f1ff110?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8NXx8dGVycmFjZSUyMGZ1cm5pdHVyZSUyMGNpdHklMjB2aWV3fGVufDF8MHx8fDE3OTg3NDI4NTh8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1654506012740-09321c969dc2?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTV8fGFwYXJ0bWVudCUyMGxpdmluZyUyMHJvb218ZW58MXwwfHx8MTc5ODc0MTI4Mnww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1620086464194-5127366b51ea?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTZ8fGhvdXNlJTIwa2l0Y2hlbiUyMGludGVyaW9yfGVufDF8MHx8fDE3OTg3NDEzMDZ8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1761971976282-b2bb051a5474?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTF8fGd5bSUyMGludGVyaW9yJTIwZW1wdHl8ZW58MXwwfHx8MTc5ODc0MTI5Nnww&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Shelter']::TEXT[],
			'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=800',
			'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/17/Dakterras_Amsterdam.jpg/960px-Dakterras_Amsterdam.jpg'),
		('Rynok Square Apartment',
			'A 60 m² apartment on Rynok Square in the historic center of Lviv, with two bedrooms for up to four guests. It has a kitchen and a garden. There is an air-raid shelter.',
			'Квартира площею 60 м² на площі Ринок в історичному центрі Львова: дві спальні, до чотирьох гостей. Є кухня й сад. Є укриття.',
			ARRAY[
				'https://images.unsplash.com/photo-1709544345907-ceea96cb69c2?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8OXx8Y2xhc3NpYyUyMGJlZHJvb20lMjBpbnRlcmlvciUyMGJyaWdodHxlbnwxfDB8fHwxNzk4NzQzNjgwfDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1560448075-cbc16bb4af8e?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTN8fHNtYWxsJTIwYXBhcnRtZW50JTIwa2l0Y2hlbnxlbnwxfDB8fHwxNzk4NzQxMjg2fDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1788823474300-8f0b401476f8?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8NXx8YXBhcnRtZW50JTIwZGluaW5nJTIwdGFibGV8ZW58MXwwfHx8MTc5ODc0MTI0OHww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1601654253194-260e0b6984f9?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MXx8aG91c2UlMjBnYXJkZW4lMjB0ZXJyYWNlfGVufDF8MHx8fDE3OTg3NDEzMTB8MA&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Shelter']::TEXT[],
			NULL,
			NULL),
		('Forest Cabin near Lviv',
			'A 70 m² cottage in Briukhovychi, near Lviv, with two bedrooms for up to four guests. The windows look out on the forest, and there is a fireplace for the evenings. It has a kitchen and a parking space.',
			'Котедж площею 70 м² у Брюховичах біля Львова: дві спальні, до чотирьох гостей. З вікон видно ліс, а для вечора є камін. Є кухня й місце для авто.',
			ARRAY[
				'https://images.unsplash.com/photo-1698933787134-af2d451985c7?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8NXx8d29vZGVuJTIwY2FiaW4lMjBpbnRlcmlvcnxlbnwxfDB8fHwxNzk4NzQxMzIxfDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1664361238207-164532d1934e?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTV8fHdvb2RlbiUyMGNhYmluJTIwYmVkcm9vbXxlbnwxfDB8fHwxNzk4NzQxMzIzfDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1761657456935-2e9fcb390cf3?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8M3x8d29vZGVuJTIwY2FiaW4lMjBraXRjaGVufGVufDF8MHx8fDE3OTg3NDEzMjV8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1703782997454-8eb0d4d94e9c?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8M3x8d29vZGVuJTIwaG91c2UlMjBpbiUyMGZvcmVzdHxlbnwxfDB8fHwxNzk4NzQzNjc4fDA&ixlib=rb-4.1.0&w=800'
			],
			ARRAY[]::TEXT[],
			NULL,
			NULL),
		('Grand Hotel Lviv',
			'A 35 m² hotel room for two on Svobody Avenue in Lviv. The hotel has a restaurant, a spa, a gym and a concierge. There is an air-raid shelter and a generator.',
			'Номер для двох гостей, 35 м², на проспекті Свободи у Львові. У готелі є ресторан, спа, спортзал і консьєрж. Є укриття й генератор.',
			ARRAY[
				'https://images.unsplash.com/photo-1630660664869-c9d3cc676880?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8NHx8aG90ZWwlMjByb29tJTIwYmVkfGVufDF8MHx8fDE3OTg3NDEyOTB8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1774192621035-20d11389f781?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTN8fGhvdGVsJTIwbG9iYnklMjBpbnRlcmlvcnxlbnwxfDB8fHwxNzk4NzQxMjkyfDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1551530241-1ccbaa7a9a84?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8OHx8aG90ZWwlMjByZXN0YXVyYW50JTIwaW50ZXJpb3J8ZW58MXwwfHx8MTc5ODc0MTI5NHww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1798732042021-06acd9598e23?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTJ8fHNwYSUyMG1hc3NhZ2UlMjByb29tfGVufDF8MHx8fDE3OTg3NDEyNTV8MA&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Shelter', 'Generator']::TEXT[],
			'https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?w=800',
			'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cd/H%C3%B4tel_de_ville_de_Strasbourg_en_octobre_2013.jpg/960px-H%C3%B4tel_de_ville_de_Strasbourg_en_octobre_2013.jpg'),
		('Lviv City Center Hostel',
			'An 18 m² room for two in a hostel on Virmenska Street in the center of Lviv. Guests share the kitchen and the lounge. There is Wi-Fi and an air-raid shelter.',
			'Кімната на двох, 18 м², у хостелі на вулиці Вірменській у центрі Львова. Кухня й вітальня спільні. Є Wi-Fi й укриття.',
			ARRAY[
				'https://images.unsplash.com/photo-1798733413931-4f899f1c47ca?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTJ8fHNpbXBsZSUyMHR3aW4lMjByb29tJTIwdHdvJTIwYmVkc3xlbnwxfDB8fHwxNzk4NzQzNzI2fDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1718711621245-9c18514277cc?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8OHx8aG9zdGVsJTIwYnVuayUyMGJlZHN8ZW58MXwwfHx8MTc5ODc0MTMwMHww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1759722127691-7c133059a768?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTV8fGhvc3RlbCUyMGNvbW1vbiUyMHJvb218ZW58MXwwfHx8MTc5ODc0MTMwMnww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1722606490150-d270b1a5ea1b?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Mjd8fHNtYWxsJTIwYXBhcnRtZW50JTIwa2l0Y2hlbnxlbnwxfDB8fHwxNzk4NzQxMjg2fDA&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Shelter']::TEXT[],
			NULL,
			NULL),
		('Garden Villa in Lviv',
			'A 140 m² house on Stryiska Street in Lviv with four bedrooms for up to eight guests. It has a kitchen, a sauna and a garden with a barbecue. There is a parking space and a generator.',
			'Будинок площею 140 м² на вулиці Стрийській у Львові: чотири спальні, до восьми гостей. Є кухня, сауна й сад із мангалом. Є місце для авто й генератор.',
			ARRAY[
				'https://images.unsplash.com/photo-1560185007-c5ca9d2c014d?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8OXx8aG91c2UlMjBsaXZpbmclMjByb29tJTIwc29mYXxlbnwxfDB8fHwxNzk4NzQxMzA4fDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1563493461953-aeee5e293b66?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8OXx8aG91c2UlMjBraXRjaGVuJTIwaW50ZXJpb3J8ZW58MXwwfHx8MTc5ODc0MTMwNnww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1779565145536-ccdf57517151?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8M3x8YmFja3lhcmQlMjBsYXduJTIwZ2FyZGVufGVufDF8MHx8fDE3OTg3NDI4NjB8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1757940661240-f2e8d2ff93bf?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8M3x8c2F1bmElMjBpbnRlcmlvcnxlbnwxfDB8fHwxNzk4NzQxMzMxfDA&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Generator']::TEXT[],
			NULL,
			NULL),
		('Seaside Villa in Arcadia',
			'A 150 m² villa in Arcadia, Odesa, with five bedrooms for up to ten guests. It has a sea view, a pool and a barbecue. There is a kitchen, a parking space and a generator.',
			'Вілла в одеській Аркадії, 150 м²: п’ять спалень, до десяти гостей. Є вид на море, басейн і мангал. Є кухня, місце для авто й генератор.',
			ARRAY[
				'https://images.unsplash.com/photo-1779903726785-7cf25bed78f7?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTB8fGFwYXJ0bWVudCUyMGRpbmluZyUyMHRhYmxlfGVufDF8MHx8fDE3OTg3NDEyNDh8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1711114435495-76503f9f3181?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTJ8fHZpbGxhJTIwc3dpbW1pbmclMjBwb29sfGVufDF8MHx8fDE3OTg3NDEzMzN8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1628744876525-f2678d8af47f?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTF8fGhvdXNlJTIwbGl2aW5nJTIwcm9vbSUyMHNvZmF8ZW58MXwwfHx8MTc5ODc0MTMwOHww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1674672670977-bcf517fc2376?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MXx8YmFyYmVjdWUlMjBncmlsbCUyMG9uJTIwdGVycmFjZXxlbnwxfDB8fHwxNzk4NzQyODYyfDA&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Generator']::TEXT[],
			NULL,
			NULL),
		('Deribasivska Street Apartment',
			'A 50 m² apartment for two on Deribasivska Street in the center of Odesa. It has one bedroom, a kitchen and air conditioning.',
			'Квартира для двох гостей, 50 м², на Дерибасівській у центрі Одеси. Є одна спальня, кухня й кондиціонер.',
			ARRAY[
				'https://images.unsplash.com/photo-1658218729615-167c32d70537?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MjJ8fGFwYXJ0bWVudCUyMGJlZHJvb218ZW58MXwwfHx8MTc5ODc0MTI4NHww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1721522000055-795cf74e9856?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Mnx8c21hbGwlMjBhcGFydG1lbnQlMjBraXRjaGVufGVufDF8MHx8fDE3OTg3NDEyODZ8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1721045028597-a8e2ebd3a457?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MjN8fGJyaWdodCUyMGxpdmluZyUyMHJvb20lMjBwYXJxdWV0fGVufDF8MHx8fDE3OTg3NDM2ODJ8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MXx8aG90ZWwlMjBiYXRocm9vbXxlbnwxfDB8fHwxNzk4NzQxMjk4fDA&ixlib=rb-4.1.0&w=800'
			],
			ARRAY[]::TEXT[],
			NULL,
			NULL),
		('Lanzheron Beach Hostel',
			'An 18 m² room for two in a hostel at Lanzheron in Odesa, with access to the beach. The kitchen is shared. There is Wi-Fi.',
			'Кімната на двох, 18 м², у хостелі на Ланжероні в Одесі з виходом до пляжу. Кухня спільна. Є Wi-Fi.',
			ARRAY[
				'https://images.unsplash.com/photo-1690961835261-44d0ca12fc45?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Mnx8c2FuZHklMjBiZWFjaCUyMG1vcm5pbmd8ZW58MXwwfHx8MTc5ODc0MTMzNXww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1669162366639-bd5edce30ec6?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MjN8fGhvc3RlbCUyMGNvbW1vbiUyMHJvb218ZW58MXwwfHx8MTc5ODc0MTMwMnww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1627024195483-145aea7809d7?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTF8fGhvc3RlbCUyMGNvbW1vbiUyMHJvb218ZW58MXwwfHx8MTc5ODc0MTMwMnww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1723257130312-a8034128542d?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Mjl8fHNtYWxsJTIwYXBhcnRtZW50JTIwa2l0Y2hlbnxlbnwxfDB8fHwxNzk4NzQxMjg2fDA&ixlib=rb-4.1.0&w=800'
			],
			ARRAY[]::TEXT[],
			'https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?w=800',
			'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/Iceland-hotel-bedroom-hostel_%2824244295651%29.jpg/960px-Iceland-hotel-bedroom-hostel_%2824244295651%29.jpg'),
		('Sea View Apartment',
			'A 65 m² apartment on French Boulevard in Odesa with two bedrooms for up to four guests. The balcony has a sea view. There is a kitchen and a parking space.',
			'Квартира площею 65 м² на Французькому бульварі в Одесі: дві спальні, до чотирьох гостей. З балкона видно море. Є кухня й місце для авто.',
			ARRAY[
				'https://images.unsplash.com/photo-1798625053825-f76b161e0dd7?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTF8fGJhbGNvbnklMjBzZWElMjB2aWV3fGVufDF8MHx8fDE3OTg3NDEyNjJ8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1774578342100-f779e988c83d?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Nnx8YXBhcnRtZW50JTIwYmVkcm9vbXxlbnwxfDB8fHwxNzk4NzQxMjg0fDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1722764385074-3f296107a497?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8NXx8c21hbGwlMjBhcGFydG1lbnQlMjBraXRjaGVufGVufDF8MHx8fDE3OTg3NDEyODZ8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1666585958641-4f70887372a1?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8M3x8aG91c2UlMjBsaXZpbmclMjByb29tJTIwc29mYXxlbnwxfDB8fHwxNzk4NzQxMzA4fDA&ixlib=rb-4.1.0&w=800'
			],
			ARRAY[]::TEXT[],
			NULL,
			NULL),
		('Bukovel Mountain Lodge',
			'A 90 m² mountain lodge in the ski resort of Bukovel with three bedrooms for up to six guests. It has a mountain view, a fireplace, a sauna and ski storage. There is a kitchen and a generator.',
			'Гірське шале площею 90 м² на курорті Буковель: три спальні, до шести гостей. Є вид на гори, камін, сауна й місце для зберігання лиж. Є кухня й генератор.',
			ARRAY[
				'https://images.unsplash.com/photo-1696860740793-1bb7bf33cdc1?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Nnx8ZmlyZXBsYWNlJTIwbGl2aW5nJTIwcm9vbXxlbnwxfDB8fHwxNzk4NzQxMzI3fDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1727706572437-4fcda0cbd66f?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTV8fHdvb2RlbiUyMGNhYmluJTIwaW50ZXJpb3J8ZW58MXwwfHx8MTc5ODc0MTMyMXww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1794413637118-70d4e61b0aac?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8NHx8d29vZGVuJTIwY2FiaW4lMjBraXRjaGVufGVufDF8MHx8fDE3OTg3NDEzMjV8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1728404259075-209cfb5bb89c?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MXx8c2F1bmElMjBpbnRlcmlvcnxlbnwxfDB8fHwxNzk4NzQxMzMxfDA&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Generator']::TEXT[],
			NULL,
			NULL),
		('Carpathian Cottage',
			'An 80 m² cottage in Bukovel with two bedrooms for up to four guests. Hiking trails are nearby, and there is a fireplace for the evening. It has a kitchen, a parking space and a generator.',
			'Котедж площею 80 м² у Буковелі: дві спальні, до чотирьох гостей. Поруч пішохідні стежки, а для вечора є камін. Є кухня, місце для авто й генератор.',
			ARRAY[
				'https://images.unsplash.com/photo-1631630259742-c0f0b17c6c10?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MXx8d29vZGVuJTIwY2FiaW4lMjBpbnRlcmlvcnxlbnwxfDB8fHwxNzk4NzQxMzIxfDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1723111568816-48c31eca8132?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTd8fHdvb2RlbiUyMGNhYmluJTIwYmVkcm9vbXxlbnwxfDB8fHwxNzk4NzQxMzIzfDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1787755336845-45d78fe7d580?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Nnx8d29vZGVuJTIwY2FiaW4lMjBraXRjaGVufGVufDF8MHx8fDE3OTg3NDEzMjV8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1661945466362-e68c267edd08?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTR8fGNhcnBhdGhpYW4lMjBtb3VudGFpbnN8ZW58MXwwfHx8MTc5ODc0MTI2NXww&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Generator']::TEXT[],
			NULL,
			NULL),
		('Ski Lift Hotel',
			'A 32 m² hotel room for two on Kurortna Street in Bukovel. The hotel has a restaurant, a spa, ski storage and a shuttle service. There is a generator.',
			'Номер для двох гостей, 32 м², на вулиці Курортній у Буковелі. У готелі є ресторан, спа, місце для зберігання лиж і трансфер. Є генератор.',
			ARRAY[
				'https://images.unsplash.com/photo-1734456416941-416c08f0778e?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTV8fGhvdGVsJTIwcm9vbSUyMGJlZHxlbnwxfDB8fHwxNzk4NzQxMjkwfDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1797398202580-52abab7c6bf6?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Mnx8bW91bnRhaW4lMjBsb2RnZSUyMHJlc3RhdXJhbnQlMjB3b29kfGVufDF8MHx8fDE3OTg3NDM2NjF8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1754583340212-5bddfda09f7e?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MXx8c2tpcyUyMHNub3clMjBsb2RnZXxlbnwxfDB8fHwxNzk4NzQxMzQwfDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1797675445097-499e476f4d29?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTR8fHNwYSUyMG1hc3NhZ2UlMjByb29tfGVufDF8MHx8fDE3OTg3NDEyNTV8MA&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Generator']::TEXT[],
			'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=800',
			'https://images.unsplash.com/photo-1546593064-053d21199be1?w=800'),
		('Dnipro River Apartment',
			'A 48 m² apartment for two on the embankment in Dnipro. It has one bedroom, a kitchen and a balcony with a river view. There is an air-raid shelter.',
			'Квартира для двох гостей, 48 м², на набережній у Дніпрі. Є одна спальня, кухня й балкон із видом на річку. Є укриття.',
			ARRAY[
				'https://images.unsplash.com/photo-1774468680908-d7e584fbbad6?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTZ8fGFwYXJ0bWVudCUyMGJhbGNvbnklMjBjaGFpcnN8ZW58MXwwfHx8MTc5ODc0MTI1OHww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1798706405884-578aea1af94f?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTN8fGJyaWdodCUyMGxpdmluZyUyMHJvb20lMjBsYWtlJTIwdmlld3xlbnwxfDB8fHwxNzk4NzQzNzIxfDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1630699293333-88b76da1405d?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8NHx8YXBhcnRtZW50JTIwZW50cmFuY2UlMjBoYWxsd2F5fGVufDF8MHx8fDE3OTg3NDM2NjV8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1798625577396-175012015763?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTR8fGhvdGVsJTIwYmF0aHJvb218ZW58MXwwfHx8MTc5ODc0MTI5OHww&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Shelter']::TEXT[],
			NULL,
			NULL),
		('Modern Loft in Dnipro Center',
			'A 42 m² loft for two on Dmytra Yavornytskoho Avenue in the center of Dnipro. It has one bedroom, a kitchen, a smart TV and air conditioning. There is an air-raid shelter.',
			'Лофт для двох гостей, 42 м², на проспекті Дмитра Яворницького в центрі Дніпра. Є одна спальня, кухня, Smart TV й кондиціонер. Є укриття.',
			ARRAY[
				'https://images.unsplash.com/photo-1759264244827-1dde5bee00a5?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8N3x8bG9mdCUyMGFwYXJ0bWVudCUyMGJyaWNrfGVufDF8MHx8fDE3OTg3NDEzMTR8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1723810740471-bf12e6bf3ec1?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTN8fGxvZnQlMjBhcGFydG1lbnQlMjBicmlja3xlbnwxfDB8fHwxNzk4NzQxMzE0fDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1773098587137-1a62971cfedb?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTB8fHNtYWxsJTIwYXBhcnRtZW50JTIwa2l0Y2hlbnxlbnwxfDB8fHwxNzk4NzQxMjg2fDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1797955393267-f0eef03f2297?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MjF8fGhvdGVsJTIwYmF0aHJvb218ZW58MXwwfHx8MTc5ODc0MTI5OHww&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Shelter']::TEXT[],
			NULL,
			NULL),
		('Freedom Square Apartment',
			'A 52 m² apartment on Sumska Street in the center of Kharkiv, with two bedrooms for up to four guests. It has a kitchen and air conditioning. There is an air-raid shelter.',
			'Квартира площею 52 м² на вулиці Сумській у центрі Харкова: дві спальні, до чотирьох гостей. Є кухня й кондиціонер. Є укриття.',
			ARRAY[
				'https://images.unsplash.com/photo-1781249144509-b275faf929f1?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MjZ8fHNtYWxsJTIwYXBhcnRtZW50JTIwa2l0Y2hlbnxlbnwxfDB8fHwxNzk4NzQxMjg2fDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1781249144235-7dff19f6e7db?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Mjd8fGFwYXJ0bWVudCUyMGJlZHJvb218ZW58MXwwfHx8MTc5ODc0MTI4NHww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1781249144416-46a743be97a0?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTl8fHNtYWxsJTIwYXBhcnRtZW50JTIwa2l0Y2hlbnxlbnwxfDB8fHwxNzk4NzQxMjg2fDA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1781249144347-32719b169201?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Nnx8YXBhcnRtZW50JTIwYmF0aHJvb218ZW58MXwwfHx8MTc5ODc0MTI4OHww&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Shelter']::TEXT[],
			'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?w=800',
			'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b1/Cat_with_window_in_wooster_%28Unsplash%29.jpg/960px-Cat_with_window_in_wooster_%28Unsplash%29.jpg'),
		('Kharkiv Palace Hotel',
			'A 38 m² hotel room for two on Svobody Square in Kharkiv. The hotel has a restaurant, a gym, room service and a concierge. There is an air-raid shelter and a generator.',
			'Номер для двох гостей, 38 м², на площі Свободи в Харкові. У готелі є ресторан, спортзал, обслуговування в номері й консьєрж. Є укриття й генератор.',
			ARRAY[
				'https://images.unsplash.com/photo-1631049035182-249067d7618e?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8N3x8aG90ZWwlMjByb29tJTIwYmVkfGVufDF8MHx8fDE3OTg3NDEyOTB8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1759038085950-1234ca8f5fed?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8NXx8aG90ZWwlMjBsb2JieSUyMGludGVyaW9yfGVufDF8MHx8fDE3OTg3NDEyOTJ8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1549488344-1f9b8d2bd1f3?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8NHx8aG90ZWwlMjByZXN0YXVyYW50JTIwaW50ZXJpb3J8ZW58MXwwfHx8MTc5ODc0MTI5NHww&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1797679465663-1b614edd831a?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8N3x8Z3ltJTIwaW50ZXJpb3IlMjBlbXB0eXxlbnwxfDB8fHwxNzk4NzQxMjk2fDA&ixlib=rb-4.1.0&w=800'
			],
			ARRAY['Shelter', 'Generator']::TEXT[],
			NULL,
			NULL),
		('Classic Apartment on Virmenska',
			'A 48 m² apartment for two on Virmenska Street in Lviv. It has one bedroom, a kitchen and a washing machine.',
			'Квартира для двох гостей, 48 м², на вулиці Вірменській у Львові. Є одна спальня, кухня й пральна машина.',
			ARRAY[
				'https://images.unsplash.com/photo-1713832140683-127683601a67?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTZ8fGFwYXJ0bWVudCUyMGRpbmluZyUyMHRhYmxlfGVufDF8MHx8fDE3OTg3NDEyNDh8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1609266117579-5bb972860d27?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8OHx8c21hbGwlMjBhcGFydG1lbnQlMjBraXRjaGVufGVufDF8MHx8fDE3OTg3NDEyODZ8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1720430499911-e9561ba73fa3?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Mnx8d2FzaGluZyUyMG1hY2hpbmUlMjBpbiUyMGJhdGhyb29tfGVufDF8MHx8fDE3OTg3NDM2Njl8MA&ixlib=rb-4.1.0&w=800',
				'https://images.unsplash.com/photo-1720430499886-8943f89990e1?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MXx8d2FzaGluZyUyMG1hY2hpbmUlMjBpbiUyMGJhdGhyb29tfGVufDF8MHx8fDE3OTg3NDM2Njl8MA&ixlib=rb-4.1.0&w=800'
			],
			ARRAY[]::TEXT[],
			NULL,
			NULL)
)
UPDATE "accommodations" AS a SET
	"description" = COALESCE(NULLIF(a."description", ''), d."description"),
	"descriptionUk" = COALESCE(NULLIF(a."descriptionUk", ''), d."descriptionUk"),
	"images" = CASE WHEN a."images" = '{}' THEN d."images" ELSE a."images" END,
	"amenities" = a."amenities" || ARRAY(
		SELECT added."name" FROM unnest(d."amenities") WITH ORDINALITY AS added ("name", "place")
		WHERE added."name" <> ALL (a."amenities") ORDER BY added."place"
	),
	"image" = CASE WHEN a."image" = d."oldCover" THEN d."newCover" ELSE a."image" END
FROM "demo" AS d
WHERE a."demoKind" IS NOT NULL AND a."name" = d."name";

-- A mistake in the Ukrainian name
UPDATE "accommodations" SET "nameUk" = 'Гірське шале в Буковелі'
WHERE "demoKind" IS NOT NULL AND "name" = 'Bukovel Mountain Lodge' AND "nameUk" = 'Гірський шале в Буковелі';

COMMIT;
