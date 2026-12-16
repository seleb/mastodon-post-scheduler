import { html as htmlReadme } from '../README.md';
import pkg from '../package.json' with { type: 'json' };
import { cancelScheduledPost, getScheduledPosts, postToot } from './mastodon';

const elForm = document.querySelector<HTMLFormElement>('#formPost');
const elMedia = document.querySelector<HTMLOListElement>('#listMedia');
const elFile = document.querySelector<HTMLInputElement>('#media');
const elAbout = document.querySelector<HTMLDivElement>('#about');
const elVersion = document.querySelector<HTMLSpanElement>('#version');
const elScheduledPosts =
	document.querySelector<HTMLUListElement>('#scheduledPosts');
const elPreloader = document.querySelector<HTMLDivElement>('#preloader');
if (
	!elForm ||
	!elMedia ||
	!elFile ||
	!elAbout ||
	!elVersion ||
	!elScheduledPosts ||
	!elPreloader
)
	throw new Error('could not find elements');
elAbout.innerHTML = htmlReadme;
elVersion.textContent = pkg.version;

const getFields = () => {
	const formData = new FormData(elForm);
	const instance = formData.get('instance')?.toString().trim();
	const token = formData.get('token')?.toString().trim();
	let scheduledAt: string | null =
		formData.get('scheduledAt')?.toString() ?? '';
	try {
		scheduledAt = new Date(scheduledAt).toISOString();
	} catch {
		scheduledAt = null;
	}
	const cw = formData.get('cw');
	const post = formData.get('post');
	const visibility = formData.get('visibility');
	const media = Array.from(elMedia.querySelectorAll('li')).map((i) => ({
		file: i.file,
		description: i.querySelector('textarea')?.value,
	}));
	const inReplyToId = formData
		.get('inReplyToId')
		?.toString()
		.replace(/(.*\/)?(\d+)$/, '$2');
	return {
		instance,
		token,
		scheduledAt,
		cw,
		post,
		visibility,
		media,
		inReplyToId,
	};
};

const onCancel = async (event) => {
	try {
		const id = event.currentTarget.value;
		const fields = getFields();
		await cancelScheduledPost(fields.instance, fields.token, id);
		await updateScheduledPosts();
	} catch (err) {
		console.error(err);
		// eslint-disable-next-line no-alert
		window.alert(
			`error canceling post: ${err.message} (see console for details)`
		);
	}
};

const updateScheduledPosts = async () => {
	const fields = getFields();
	if (fields.instance && fields.token) {
		try {
			elScheduledPosts.innerHTML = '<li>loading...</li>';
			const posts = await getScheduledPosts(fields.instance, fields.token);
			if (!posts.length) {
				elScheduledPosts.innerHTML = `<li>no scheduled posts</li>`;
				return;
			}

			// sort by scheduled date instead of id
			posts.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

			elScheduledPosts.innerHTML = posts
				.map((i) => {
					const date = new Date(i.scheduledAt);
					return `
				<li>
					<i title="${i.params.visibility}">${
	{
		public: '🌎',
		unlisted: '🔓',
		private: '🔒',
		direct: '@',
	}[i.params.visibility]
}</i> <time datetime=${date.toISOString()}>${date.toString()}</time>
					${i.params.spoilerText ? `<details><summary>${i.params.spoilerText}</summary>${i.params.text}</details>` : `<div>${i.params.text}</div>`}
					
					${
	i.mediaAttachments.length
		? `<ul>
						${i.mediaAttachments
		.map(
			(m) => `<li>
							<a href="${m.url}" target="_blank" rel="noopener noreferrer">
								<img loading="lazy" src="${m.previewUrl}" alt="${m.description}" title="${m.description}" />
							</a>
						</li>`
		)
		.join('\n')}
					</ul>`
		: ''
}
					<button value=${i.id} type="button">cancel</button>
				</li>`;
				})
				.join('\n');
			elScheduledPosts.querySelectorAll('button').forEach((b) => {
				b.addEventListener('click', onCancel);
			});
		} catch (err) {
			console.error(err);
			elScheduledPosts.innerHTML = `<li>error fetching posts: ${err.message} (see console for details)</li>`;
		}
	} else {
		elScheduledPosts.innerHTML =
			'<li>instance + access token required to fetch posts</li>';
	}
};

const schedulePost = async () => {
	try {
		const fields = getFields();

		if (!fields.scheduledAt) throw new Error('no scheduled date set');

		await postToot(fields.instance, fields.token, {
			scheduledAt: fields.scheduledAt,
			spoilerText: fields.cw,
			status: fields.post,
			visibility: fields.visibility,
			media: fields.media,
			inReplyToId: fields.inReplyToId,
		});

		elForm.querySelector('#cw').value = '';
		elForm.querySelector('#post').value = '';
		elMedia.innerHTML = '';
	} catch (err) {
		console.error(err);
		// eslint-disable-next-line no-alert
		window.alert(
			`error scheduling post: ${err.message} (see console for details)`
		);
	}
};

elForm.addEventListener('submit', async (event) => {
	event.preventDefault();
	if (!event.submitter) throw new Error('no submitter');

	if (event.submitter.value === 'refresh posts') {
		// eslint-disable-next-line no-param-reassign
		event.submitter.disabled = true;
		await updateScheduledPosts();
		// eslint-disable-next-line no-param-reassign
		event.submitter.disabled = false;
	} else if (event.submitter.value === 'schedule new post') {
		// eslint-disable-next-line no-param-reassign
		event.submitter.disabled = true;
		await schedulePost();
		// eslint-disable-next-line no-param-reassign
		event.submitter.disabled = false;

		await updateScheduledPosts();
	}
});

elFile.addEventListener('change', (event) => {
	(Array.from(event.currentTarget.files) as File[]).forEach((i) => {
		const elLi = document.createElement('li');
		elLi.innerHTML = `<span>${i.name} (${i.type})</span> <div></div> <label>description <textarea></textarea></label> <button type="button">remove</button>`;
		elLi.file = i;
		elLi.querySelector('button')?.addEventListener('click', () => {
			elLi.remove();
		});
		let preview;
		if (i.type.startsWith('image')) {
			preview = document.createElement('img');
			preview.src = URL.createObjectURL(i);
		} else if (i.type.startsWith('video')) {
			preview = document.createElement('video');
			preview.src = URL.createObjectURL(i);
		} else if (i.type.startsWith('audio')) {
			preview = document.createElement('audio');
			preview.src = URL.createObjectURL(i);
		} else {
			preview = document.createElement('div');
			preview.textContent = 'no preview available';
		}
		elLi.querySelector('div')?.replaceWith(preview);
		elMedia.append(elLi);
	});
	elFile.value = null;
});
updateScheduledPosts();
elPreloader.remove();
