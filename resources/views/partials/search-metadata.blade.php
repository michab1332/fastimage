@php
    $application = [
        '@context' => 'https://schema.org',
        '@type' => 'WebApplication',
        'name' => 'fastimage',
        'url' => route('home'),
        'description' => $description,
        'applicationCategory' => 'MultimediaApplication',
        'operatingSystem' => 'Any',
        'offers' => ['@type' => 'Offer', 'price' => 0, 'priceCurrency' => 'USD'],
    ];
@endphp
<meta name="description" content="{{ $description }}">
<link rel="canonical" href="{{ route('home') }}">

<meta property="og:type" content="website">
<meta property="og:site_name" content="fastimage">
<meta property="og:title" content="{{ $title }}">
<meta property="og:description" content="{{ $description }}">
<meta property="og:url" content="{{ route('home') }}">
<meta property="og:image" content="{{ asset('link-preview.png') }}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A flying saucer pulls a photo in with a beam of light">
<meta name="twitter:card" content="summary_large_image">

<script type="application/ld+json">{!! json_encode($application, JSON_UNESCAPED_SLASHES | JSON_HEX_TAG) !!}</script>
